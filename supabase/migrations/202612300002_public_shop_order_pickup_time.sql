alter table public.public_shop_orders
  add column if not exists pickup_at timestamptz;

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
begin
  if requested_pickup_at is null or requested_pickup_at <= now() then
    raise exception 'Choose a future pickup time';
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

revoke all on function public.submit_public_shop_order(uuid, text, text, jsonb, uuid, timestamptz)
  from public, anon;
grant execute on function public.submit_public_shop_order(uuid, text, text, jsonb, uuid, timestamptz)
  to anon, authenticated;
