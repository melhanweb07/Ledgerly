alter table public.businesses
  add column if not exists delivery_enabled boolean not null default false,
  add column if not exists delivery_charge numeric(12, 2) not null default 0
    check (delivery_charge >= 0),
  add column if not exists opening_time time,
  add column if not exists closing_time time;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'businesses_shop_hours_order_check'
      and conrelid = 'public.businesses'::regclass
  ) then
    alter table public.businesses
      add constraint businesses_shop_hours_order_check
      check (opening_time is null or closing_time is null or opening_time < closing_time);
  end if;
end;
$$;

grant update (delivery_enabled, delivery_charge, opening_time, closing_time) on public.businesses to authenticated;

alter table public.public_shop_orders
  add column if not exists fulfillment_method text not null default 'pickup'
    check (fulfillment_method in ('pickup', 'delivery')),
  add column if not exists delivery_address text,
  add column if not exists delivery_charge numeric(12, 2) not null default 0
    check (delivery_charge >= 0);

create or replace function public.get_public_shop_catalog(target_business_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  catalog jsonb;
begin
  select jsonb_build_object(
    'shop', jsonb_build_object(
      'id', b.id,
      'name', b.name,
      'business_type', b.business_type,
      'description', b.share_description,
      'image_url', b.share_image_url,
      'delivery_enabled', b.delivery_enabled,
      'delivery_charge', b.delivery_charge,
      'opening_time', b.opening_time,
      'closing_time', b.closing_time
    ),
    'products', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'name', p.name,
          'description', p.description,
          'image_url', p.image_url,
          'tax_rate', p.tax_rate,
          'category', c.name,
          'variants', coalesce(v.items, '[]'::jsonb)
        )
        order by p.created_at desc
      )
      from public.products p
      left join public.categories c
        on c.id = p.category_id and c.business_id = p.business_id and c.is_active
      join lateral (
        select jsonb_agg(
          jsonb_build_object(
            'id', pv.id,
            'name', pv.name,
            'unit', pv.unit,
            'price', pv.selling_price
          )
          order by pv.created_at
        ) as items
        from public.product_variants pv
        where pv.product_id = p.id
          and pv.business_id = p.business_id
          and pv.is_active
      ) v on v.items is not null
      where p.business_id = b.id and p.is_active
    ), '[]'::jsonb)
  )
  into catalog
  from public.businesses b
  where b.id = target_business_id
    and b.share_enabled
    and b.status = 'active';

  return catalog;
end;
$$;

create or replace function public.submit_public_shop_order(
  target_business_id uuid,
  customer_name text,
  customer_phone text,
  cart_items jsonb,
  order_request_id uuid,
  requested_pickup_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  order_result jsonb;
  shop record;
  requested_local_time timestamp;
begin
  if requested_pickup_at is null or requested_pickup_at <= now() then
    raise exception 'Choose a future pickup time today';
  end if;

  requested_local_time := requested_pickup_at at time zone 'Asia/Kolkata';
  if requested_local_time::date <> (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Pickup must be scheduled for today';
  end if;

  select opening_time, closing_time into shop
  from public.businesses
  where id = target_business_id
    and share_enabled
    and status = 'active';
  if not found then
    raise exception 'This shop is unavailable';
  end if;
  if shop.opening_time is not null and requested_local_time::time < shop.opening_time then
    raise exception 'Choose a pickup time during shop opening hours';
  end if;
  if shop.closing_time is not null and requested_local_time::time > shop.closing_time then
    raise exception 'Choose a pickup time during shop opening hours';
  end if;

  order_result := public.submit_public_shop_order(
    target_business_id,
    customer_name,
    customer_phone,
    cart_items,
    order_request_id
  );

  update public.public_shop_orders
  set pickup_at = requested_pickup_at,
      updated_at = now()
  where business_id = target_business_id
    and request_id = order_request_id;

  if not found then
    raise exception 'Could not save the requested pickup time';
  end if;

  return order_result;
end;
$$;

create or replace function public.submit_public_shop_order(
  target_business_id uuid,
  customer_name text,
  customer_phone text,
  cart_items jsonb,
  order_request_id uuid,
  requested_pickup_at timestamptz,
  requested_fulfillment_method text,
  requested_delivery_address text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  shop record;
  existing_order record;
  order_result jsonb;
  order_id uuid;
  delivery_fee numeric(12, 2) := 0;
  base_subtotal numeric(12, 2);
  updated_total numeric(12, 2);
  requested_local_time timestamp;
begin
  perform pg_advisory_xact_lock(hashtext('public-order:' || target_business_id::text));
  select id, order_number, grand_total, fulfillment_method, pickup_at, delivery_address
  into existing_order
  from public.public_shop_orders
  where business_id = target_business_id
    and request_id = order_request_id;
  if found then
    return jsonb_build_object(
      'order_id', existing_order.id,
      'order_number', existing_order.order_number,
      'grand_total', existing_order.grand_total,
      'fulfillment_method', existing_order.fulfillment_method,
      'pickup_at', existing_order.pickup_at,
      'delivery_address', existing_order.delivery_address
    );
  end if;

  if requested_fulfillment_method is null
    or requested_fulfillment_method not in ('pickup', 'delivery') then
    raise exception 'Choose pickup or delivery';
  end if;
  if requested_fulfillment_method = 'pickup'
    and (requested_pickup_at is null or requested_pickup_at <= now()) then
    raise exception 'Choose a future pickup time today';
  end if;
  if requested_fulfillment_method = 'pickup' then
    requested_local_time := requested_pickup_at at time zone 'Asia/Kolkata';
    if requested_local_time::date <> (now() at time zone 'Asia/Kolkata')::date then
      raise exception 'Pickup must be scheduled for today';
    end if;
  end if;

  select id, delivery_enabled, delivery_charge, opening_time, closing_time
  into shop
  from public.businesses
  where id = target_business_id
    and share_enabled
    and status = 'active';
  if not found then
    raise exception 'This shop is unavailable';
  end if;

  if requested_fulfillment_method = 'delivery' then
    if not shop.delivery_enabled then
      raise exception 'Delivery is not available from this shop';
    end if;
    if requested_delivery_address is null
      or length(btrim(requested_delivery_address)) not between 1 and 500 then
      raise exception 'Enter a valid delivery address';
    end if;
    delivery_fee := shop.delivery_charge;
  elsif shop.opening_time is not null and requested_local_time::time < shop.opening_time then
    raise exception 'Choose a pickup time during shop opening hours';
  elsif shop.closing_time is not null and requested_local_time::time > shop.closing_time then
    raise exception 'Choose a pickup time during shop opening hours';
  end if;

  if requested_fulfillment_method = 'pickup' then
    order_result := public.submit_public_shop_order(
      target_business_id,
      customer_name,
      customer_phone,
      cart_items,
      order_request_id,
      requested_pickup_at
    );
  else
    order_result := public.submit_public_shop_order(
      target_business_id,
      customer_name,
      customer_phone,
      cart_items,
      order_request_id
    );
  end if;
  order_id := (order_result->>'order_id')::uuid;

  select subtotal, tax_total, delivery_charge
  into existing_order
  from public.public_shop_orders
  where id = order_id
    and business_id = target_business_id
  for update;
  if not found then
    raise exception 'Could not load the new order';
  end if;

  base_subtotal := existing_order.subtotal - existing_order.delivery_charge;

  update public.public_shop_orders
  set fulfillment_method = requested_fulfillment_method,
      delivery_address = case
        when requested_fulfillment_method = 'delivery' then btrim(requested_delivery_address)
        else null
      end,
      delivery_charge = delivery_fee,
      subtotal = base_subtotal + delivery_fee,
      grand_total = base_subtotal + existing_order.tax_total + delivery_fee,
      updated_at = now()
  where id = order_id
    and business_id = target_business_id;

  if delivery_fee > 0 then
    insert into public.public_shop_order_items (
      business_id, order_id, product_name, variant_name, quantity,
      unit_price, tax_rate, tax_amount, line_total
    ) values (
      target_business_id, order_id, 'Delivery charge', 'Delivery', 1,
      delivery_fee, 0, 0, delivery_fee
    );
  end if;

  select grand_total into updated_total
  from public.public_shop_orders
  where id = order_id
    and business_id = target_business_id;

  return jsonb_set(order_result, '{grand_total}', to_jsonb(updated_total), true)
    || jsonb_build_object(
      'fulfillment_method', requested_fulfillment_method,
      'pickup_at', case when requested_fulfillment_method = 'pickup' then requested_pickup_at else null end,
      'delivery_address', case when requested_fulfillment_method = 'delivery' then btrim(requested_delivery_address) else null end
    );
end;
$$;

revoke all on function public.submit_public_shop_order(uuid, text, text, jsonb, uuid, timestamptz, text, text)
  from public, anon;
grant execute on function public.submit_public_shop_order(uuid, text, text, jsonb, uuid, timestamptz, text, text)
  to anon, authenticated;
