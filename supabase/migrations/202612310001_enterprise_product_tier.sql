alter table public.businesses
  drop constraint if exists businesses_subscription_product_limit_check;

alter table public.businesses
  add constraint businesses_subscription_product_limit_check
    check (subscription_product_limit in (50, 70, 130));

create or replace function public.require_active_business_subscription()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  subscription_expiry timestamptz;
begin
  select subscription_expires_at into subscription_expiry
  from public.businesses
  where id = new.business_id;

  if subscription_expiry is null or subscription_expiry <= now() then
    raise exception 'An active NammaDukaan subscription is required to create invoices. Choose a plan for up to 50, 70, or 130 products.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function public.enforce_business_product_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  subscription_expiry timestamptz;
  subscribed_limit integer;
  allowed_limit integer;
  existing_product_count integer;
begin
  if tg_op = 'UPDATE' and new.business_id = old.business_id then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext('product-limit:' || new.business_id::text));

  select subscription_expires_at, subscription_product_limit
  into subscription_expiry, subscribed_limit
  from public.businesses
  where id = new.business_id;
  if not found then
    raise exception 'Business not found';
  end if;

  allowed_limit := case
    when subscription_expiry > now() then subscribed_limit
    else 50
  end;

  select count(*) into existing_product_count
  from public.products
  where business_id = new.business_id;

  if existing_product_count >= allowed_limit then
    if allowed_limit = 50 then
      raise exception 'The 50-product plan limit is reached. Upgrade to a higher product plan to continue.';
    elsif allowed_limit = 70 then
      raise exception 'The 70-product plan limit is reached. Upgrade to the ₹530 plan to add up to 130 products.';
    end if;
    raise exception 'The 130-product maximum is reached.';
  end if;

  return new;
end;
$$;

create or replace function public.activate_business_subscription(
  target_business_id uuid,
  target_provider_order_id text,
  target_provider_payment_id text
)
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  payment_row public.business_subscription_payments%rowtype;
  new_expiry timestamptz;
  new_product_limit integer;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Service role required';
  end if;
  if target_provider_payment_id is null or length(target_provider_payment_id) > 100 then
    raise exception 'Invalid payment identifier';
  end if;

  select * into payment_row
  from public.business_subscription_payments
  where business_id = target_business_id
    and provider_order_id = target_provider_order_id
  for update;
  if not found then raise exception 'Subscription order not found'; end if;
  if payment_row.status = 'paid' then
    if payment_row.provider_payment_id <> target_provider_payment_id then
      raise exception 'Subscription order was already paid with another payment';
    end if;
    return payment_row.expires_at;
  end if;

  new_product_limit := case payment_row.amount_paise
    when 29900 then 50
    when 37000 then 70
    when 53000 then 130
    else null
  end;
  if new_product_limit is null then
    raise exception 'Subscription payment amount does not match an available plan';
  end if;

  update public.businesses
  set subscription_expires_at = greatest(coalesce(subscription_expires_at, now()), now()) + interval '30 days',
      subscription_product_limit = new_product_limit,
      updated_at = now()
  where id = target_business_id
  returning subscription_expires_at into new_expiry;
  if not found then raise exception 'Business not found'; end if;

  update public.business_subscription_payments
  set status = 'paid',
      provider_payment_id = target_provider_payment_id,
      paid_at = now(),
      expires_at = new_expiry
  where id = payment_row.id;

  return new_expiry;
end;
$$;

revoke all on function public.activate_business_subscription(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.activate_business_subscription(uuid, text, text)
  to service_role;
