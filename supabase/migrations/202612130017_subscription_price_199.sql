alter table public.business_subscription_payments
  drop constraint if exists business_subscription_payments_amount_paise_check,
  drop constraint if exists business_subscription_payments_amount_paise_min_check;

alter table public.business_subscription_payments
  add constraint business_subscription_payments_amount_paise_min_check
  check (amount_paise >= 100);

create or replace function public.require_active_business_subscription()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  subscription_expiry timestamptz;
begin
  select b.subscription_expires_at into subscription_expiry
  from public.businesses b
  where b.id = new.business_id;

  if subscription_expiry is null or subscription_expiry <= now() then
    raise exception 'An active NammaDukaan subscription is required to create invoices. Renew your subscription to continue.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
