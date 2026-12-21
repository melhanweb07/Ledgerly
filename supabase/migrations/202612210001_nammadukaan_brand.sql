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
