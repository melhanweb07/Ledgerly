alter table public.public_shop_orders
  drop constraint if exists public_shop_orders_status_check;

alter table public.public_shop_orders
  add constraint public_shop_orders_status_check
  check (status in ('pending', 'accepted', 'ready', 'invoiced', 'cancelled'));

create or replace function public.create_invoice_for_public_shop_order(
  target_order_id uuid
)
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
  if shop_order.status not in ('accepted', 'ready') then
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

create or replace function public.confirm_public_shop_order_payment(
  target_order_id uuid,
  payment_method text,
  payment_reference text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  shop_order public.public_shop_orders%rowtype;
  target_invoice_id uuid;
  invoice_result jsonb;
  invoice_status text;
  payment_id uuid;
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  if payment_method is null or payment_method not in ('cash', 'upi', 'card', 'bank_transfer', 'other') then
    raise exception 'Unsupported payment method';
  end if;
  if payment_reference is not null and length(btrim(payment_reference)) > 150 then
    raise exception 'Payment reference is too long';
  end if;

  select * into shop_order
  from public.public_shop_orders
  where id = target_order_id
  for update;
  if not found then raise exception 'Order not found'; end if;
  if not public.has_business_role(shop_order.business_id, array['owner', 'admin', 'cashier']) then
    raise exception 'You are not authorized to confirm payment for this order';
  end if;
  if shop_order.status not in ('accepted', 'ready', 'invoiced') then
    raise exception 'Accept the order before confirming payment';
  end if;

  target_invoice_id := shop_order.invoice_id;
  if target_invoice_id is null then
    invoice_result := public.create_invoice_for_public_shop_order(target_order_id);
    target_invoice_id := (invoice_result->>'invoice_id')::uuid;
  end if;

  select status into invoice_status
  from public.invoices
  where id = target_invoice_id and business_id = shop_order.business_id
  for update;
  if not found then raise exception 'Invoice not found'; end if;
  if invoice_status = 'paid' then
    select p.id into payment_id
    from public.payments p
    where p.business_id = shop_order.business_id
      and p.invoice_id = target_invoice_id
      and p.status = 'succeeded'
    order by p.created_at desc
    limit 1;
    return jsonb_build_object('invoice_id', target_invoice_id, 'payment_id', payment_id, 'duplicate', true);
  end if;
  if invoice_status <> 'pending' then raise exception 'Invoice cannot be marked paid'; end if;
  if shop_order.grand_total <= 0 then raise exception 'No payment is due for this order'; end if;

  insert into public.payments (
    business_id, invoice_id, payment_method, amount, status, reference, confirmed_by
  ) values (
    shop_order.business_id, target_invoice_id, payment_method, shop_order.grand_total,
    'succeeded', nullif(btrim(payment_reference), ''), current_user_id
  ) returning id into payment_id;

  update public.invoices
  set status = 'paid'
  where business_id = shop_order.business_id and id = target_invoice_id and status = 'pending';

  return jsonb_build_object('invoice_id', target_invoice_id, 'payment_id', payment_id, 'duplicate', false);
end;
$$;
