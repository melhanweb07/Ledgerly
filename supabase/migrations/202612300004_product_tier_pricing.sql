alter table public.businesses
  add column if not exists subscription_product_limit integer not null default 50
    check (subscription_product_limit in (50, 70));

grant select (subscription_product_limit) on public.businesses to authenticated;

create or replace function public.protect_subscription_product_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.role() <> 'service_role' then
    if tg_op = 'INSERT' and new.subscription_product_limit <> 50 then
      raise exception 'Subscription product limits are assigned after verified payment';
    end if;
    if tg_op = 'UPDATE'
      and new.subscription_product_limit is distinct from old.subscription_product_limit then
      raise exception 'Subscription product limits are assigned after verified payment';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists businesses_protect_subscription_product_limit on public.businesses;
create trigger businesses_protect_subscription_product_limit
  before insert or update of subscription_product_limit on public.businesses
  for each row execute function public.protect_subscription_product_limit();

revoke all on function public.protect_subscription_product_limit() from public, anon, authenticated;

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
    raise exception 'An active NammaDukaan subscription is required to create invoices. Choose ₹299 for up to 50 products or ₹370 for up to 70 products.'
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
    when subscription_expiry > now() and subscribed_limit = 70 then 70
    else 50
  end;

  select count(*) into existing_product_count
  from public.products
  where business_id = new.business_id;

  if existing_product_count >= allowed_limit then
    if allowed_limit = 50 then
      raise exception 'The 50-product plan limit is reached. Upgrade to the ₹370 plan to add up to 70 products.';
    end if;
    raise exception 'The 70-product maximum is reached.';
  end if;

  return new;
end;
$$;

drop trigger if exists products_enforce_business_product_limit on public.products;
create trigger products_enforce_business_product_limit
  before insert or update of business_id on public.products
  for each row execute function public.enforce_business_product_limit();

revoke all on function public.enforce_business_product_limit() from public, anon, authenticated;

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

  new_product_limit := case when payment_row.amount_paise = 37000 then 70 else 50 end;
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
