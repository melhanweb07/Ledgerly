alter table public.businesses
  add column if not exists subscription_expires_at timestamptz;

grant select (subscription_expires_at) on public.businesses to authenticated;

create table if not exists public.business_subscription_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  requested_by uuid not null references auth.users(id),
  provider_order_id text not null unique,
  provider_payment_id text unique,
  amount_paise integer not null check (amount_paise = 24900),
  status text not null default 'pending' check (status in ('pending', 'paid')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  expires_at timestamptz
);

create index if not exists business_subscription_payments_business_created_idx
  on public.business_subscription_payments(business_id, created_at desc);

alter table public.business_subscription_payments enable row level security;

drop policy if exists "Business members view subscription payments" on public.business_subscription_payments;
create policy "Business members view subscription payments"
  on public.business_subscription_payments for select to authenticated
  using (public.is_business_member(business_id));

grant select on public.business_subscription_payments to authenticated;
revoke insert, update, delete, truncate on public.business_subscription_payments from anon, authenticated;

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
    raise exception 'An active Ledgerly subscription is required to create invoices. Renew for ₹249 to continue.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists invoices_require_active_subscription on public.invoices;
create trigger invoices_require_active_subscription
  before insert on public.invoices
  for each row execute function public.require_active_business_subscription();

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

  update public.businesses
  set subscription_expires_at = greatest(coalesce(subscription_expires_at, now()), now()) + interval '30 days',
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

revoke all on function public.require_active_business_subscription() from public, anon, authenticated;
revoke all on function public.activate_business_subscription(uuid, text, text) from public, anon, authenticated;
grant execute on function public.activate_business_subscription(uuid, text, text) to service_role;
