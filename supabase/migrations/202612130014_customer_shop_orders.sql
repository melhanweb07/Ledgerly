create table if not exists public.public_shop_orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  request_id uuid not null default gen_random_uuid(),
  order_number text not null,
  customer_name text not null,
  customer_phone text not null,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'invoiced', 'cancelled')),
  subtotal numeric(12,2) not null check (subtotal >= 0),
  tax_total numeric(12,2) not null check (tax_total >= 0),
  grand_total numeric(12,2) not null check (grand_total >= 0),
  invoice_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, request_id),
  unique (business_id, order_number),
  foreign key (business_id, invoice_id)
    references public.invoices(business_id, id)
);

create table if not exists public.public_shop_order_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  order_id uuid not null,
  product_id uuid,
  variant_id uuid,
  product_name text not null,
  variant_name text not null,
  sku text,
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  tax_rate numeric(5,2) not null check (tax_rate between 0 and 100),
  tax_amount numeric(12,2) not null check (tax_amount >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  foreign key (business_id, order_id)
    references public.public_shop_orders(business_id, id) on delete cascade,
  foreign key (business_id, product_id)
    references public.products(business_id, id),
  foreign key (business_id, variant_id)
    references public.product_variants(business_id, id)
);

create index if not exists public_shop_orders_business_created_idx
  on public.public_shop_orders(business_id, created_at desc);
create index if not exists public_shop_order_items_order_idx
  on public.public_shop_order_items(business_id, order_id);

alter table public.public_shop_orders enable row level security;
alter table public.public_shop_order_items enable row level security;

drop policy if exists "Members view public shop orders" on public.public_shop_orders;
create policy "Members view public shop orders"
  on public.public_shop_orders for select to authenticated
  using (public.is_business_member(business_id));

drop policy if exists "Members update public shop orders" on public.public_shop_orders;
create policy "Members update public shop orders"
  on public.public_shop_orders for update to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin', 'cashier']))
  with check (public.has_business_role(business_id, array['owner', 'admin', 'cashier']));

drop policy if exists "Members view public shop order items" on public.public_shop_order_items;
create policy "Members view public shop order items"
  on public.public_shop_order_items for select to authenticated
  using (public.is_business_member(business_id));

grant select, update on public.public_shop_orders to authenticated;
grant select on public.public_shop_order_items to authenticated;
revoke all on public.public_shop_orders, public.public_shop_order_items from anon;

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
      'image_url', b.share_image_url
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
  order_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  business record;
  existing_order record;
  item jsonb;
  variant record;
  order_line jsonb;
  validated_lines jsonb := '[]'::jsonb;
  order_id uuid;
  order_number text;
  line_quantity numeric;
  line_subtotal numeric;
  line_tax numeric;
  subtotal_amount numeric := 0;
  tax_amount numeric := 0;
  total_amount numeric := 0;
  item_count integer := 0;
  today_count integer;
begin
  if order_request_id is null then raise exception 'Order request is missing'; end if;
  perform pg_advisory_xact_lock(hashtext('public-order:' || target_business_id::text));
  select * into existing_order
  from public.public_shop_orders
  where business_id = target_business_id and request_id = order_request_id;
  if found then
    return jsonb_build_object(
      'order_id', existing_order.id,
      'order_number', existing_order.order_number,
      'grand_total', existing_order.grand_total
    );
  end if;

  select * into business
  from public.businesses
  where id = target_business_id and share_enabled and status = 'active';
  if not found then raise exception 'This shop is unavailable'; end if;

  if customer_name is null or length(btrim(customer_name)) not between 1 and 120 then
    raise exception 'Enter a valid customer name';
  end if;
  if customer_phone is null or length(btrim(customer_phone)) not between 7 and 30 then
    raise exception 'Enter a valid phone number';
  end if;
  if cart_items is null or jsonb_typeof(cart_items) <> 'array'
    or jsonb_array_length(cart_items) = 0 or jsonb_array_length(cart_items) > 50 then
    raise exception 'Choose between 1 and 50 products';
  end if;

  for item in select value from jsonb_array_elements(cart_items)
  loop
    item_count := item_count + 1;
    if nullif(item->>'variant_id', '') is null then raise exception 'Invalid product selection'; end if;
    begin
      line_quantity := (item->>'quantity')::numeric;
    exception when others then
      raise exception 'Invalid product quantity';
    end;
    if line_quantity <= 0 or line_quantity > 99999 or line_quantity <> round(line_quantity, 3) then
      raise exception 'Invalid product quantity';
    end if;

    select pv.*, p.name as product_name, p.tax_rate, p.is_active as product_is_active
    into variant
    from public.product_variants pv
    join public.products p
      on p.id = pv.product_id and p.business_id = pv.business_id
    where pv.id = (item->>'variant_id')::uuid
      and pv.business_id = target_business_id
      and pv.is_active
      and p.is_active;
    if not found then raise exception 'A selected product is no longer available'; end if;

    line_subtotal := round(variant.selling_price * line_quantity, 2);
    line_tax := round(line_subtotal * variant.tax_rate / 100, 2);
    subtotal_amount := subtotal_amount + line_subtotal;
    tax_amount := tax_amount + line_tax;
    validated_lines := validated_lines || jsonb_build_array(jsonb_build_object(
      'product_id', variant.product_id,
      'variant_id', variant.id,
      'product_name', variant.product_name,
      'variant_name', variant.name,
      'sku', variant.sku,
      'quantity', line_quantity,
      'unit_price', variant.selling_price,
      'tax_rate', variant.tax_rate,
      'tax_amount', line_tax,
      'line_total', line_subtotal + line_tax
    ));
  end loop;

  total_amount := subtotal_amount + tax_amount;
  select count(*) into today_count
  from public.public_shop_orders
  where business_id = target_business_id
    and created_at >= date_trunc('day', now());
  order_number := 'ORD-' || to_char(now(), 'YYMMDD') || '-' || lpad((today_count + 1)::text, 4, '0');

  insert into public.public_shop_orders (
    business_id, request_id, order_number, customer_name, customer_phone,
    subtotal, tax_total, grand_total
  ) values (
    target_business_id, order_request_id, order_number, btrim(customer_name), btrim(customer_phone),
    subtotal_amount, tax_amount, total_amount
  ) returning id into order_id;

  for order_line in select value from jsonb_array_elements(validated_lines)
  loop
    insert into public.public_shop_order_items (
      business_id, order_id, product_id, variant_id, product_name, variant_name,
      sku, quantity, unit_price, tax_rate, tax_amount, line_total
    ) values (
      target_business_id, order_id,
      (order_line->>'product_id')::uuid, (order_line->>'variant_id')::uuid,
      order_line->>'product_name', order_line->>'variant_name', order_line->>'sku',
      (order_line->>'quantity')::numeric, (order_line->>'unit_price')::numeric,
      (order_line->>'tax_rate')::numeric, (order_line->>'tax_amount')::numeric,
      (order_line->>'line_total')::numeric
    );
  end loop;

  return jsonb_build_object(
    'order_id', order_id,
    'order_number', order_number,
    'grand_total', total_amount
  );
end;
$$;

create or replace function public.create_invoice_for_public_shop_order(target_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  shop_order public.public_shop_orders%rowtype;
  business record;
  customer record;
  invoice record;
  invoice_number text;
  today_count integer;
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  select * into shop_order
  from public.public_shop_orders
  where id = target_order_id
  for update;
  if not found then raise exception 'Order not found'; end if;
  if not public.is_business_member(shop_order.business_id) then
    raise exception 'You do not belong to this business';
  end if;
  if shop_order.invoice_id is not null then
    return jsonb_build_object('invoice_id', shop_order.invoice_id, 'duplicate', true);
  end if;
  if shop_order.status <> 'accepted' then
    raise exception 'Accept the order before creating its invoice';
  end if;

  perform pg_advisory_xact_lock(hashtext(shop_order.business_id::text));
  select * into business
  from public.businesses
  where id = shop_order.business_id;

  insert into public.customers (business_id, phone, name)
  values (shop_order.business_id, shop_order.customer_phone, shop_order.customer_name)
  on conflict (business_id, phone) do update
    set name = coalesce(excluded.name, public.customers.name),
        updated_at = now()
  returning * into customer;

  select count(*) into today_count
  from public.invoices
  where business_id = shop_order.business_id
    and created_at >= date_trunc('day', now());
  invoice_number := coalesce(business.invoice_prefix, 'INV') || '-'
    || to_char(now(), 'YYMMDD') || '-' || lpad((today_count + 1)::text, 4, '0');

  insert into public.invoices (
    business_id, invoice_number, created_by, customer_id, customer_name, customer_phone,
    status, subtotal, discount_total, tax_total, grand_total, currency_code,
    business_snapshot, invoice_snapshot
  ) values (
    shop_order.business_id, invoice_number, current_user_id, customer.id,
    shop_order.customer_name, shop_order.customer_phone, 'pending',
    shop_order.subtotal, 0, shop_order.tax_total, shop_order.grand_total, 'INR',
    jsonb_build_object(
      'name', business.name, 'address', business.address, 'phone', business.phone,
      'gstin', business.gstin, 'logo_url', business.logo_url
    ),
    jsonb_build_object('created_at', now(), 'public_shop_order', shop_order.order_number)
  ) returning * into invoice;

  insert into public.invoice_items (
    business_id, invoice_id, product_id, variant_id, product_name, variant_name, sku,
    quantity, unit_price, discount_amount, tax_rate, tax_amount, line_total
  )
  select business_id, invoice.id, product_id, variant_id, product_name, variant_name, sku,
    quantity, unit_price, 0, tax_rate, tax_amount, line_total
  from public.public_shop_order_items
  where order_id = shop_order.id and business_id = shop_order.business_id;

  update public.public_shop_orders
  set status = 'invoiced', invoice_id = invoice.id, updated_at = now()
  where id = shop_order.id and business_id = shop_order.business_id;

  return jsonb_build_object(
    'invoice_id', invoice.id,
    'invoice_number', invoice.invoice_number,
    'duplicate', false
  );
end;
$$;

revoke all on function public.get_public_shop_catalog(uuid) from public;
revoke all on function public.submit_public_shop_order(uuid, text, text, jsonb, uuid) from public;
revoke all on function public.create_invoice_for_public_shop_order(uuid) from public, anon;
grant execute on function public.get_public_shop_catalog(uuid) to anon, authenticated;
grant execute on function public.submit_public_shop_order(uuid, text, text, jsonb, uuid) to anon, authenticated;
grant execute on function public.create_invoice_for_public_shop_order(uuid) to authenticated;
