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
  invoice_status text;
  payment_id uuid;
  invoice_result jsonb;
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
  if shop_order.status not in ('accepted', 'invoiced') then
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

revoke all on function public.confirm_public_shop_order_payment(uuid, text, text) from public, anon;
grant execute on function public.confirm_public_shop_order_payment(uuid, text, text) to authenticated;
