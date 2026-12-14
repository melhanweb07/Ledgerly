create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from public, anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.platform_admins
    where user_id = auth.uid()
  );
$$;

create or replace function public.get_platform_shop_overview()
returns table (
  business_id uuid,
  shop_name text,
  business_type text,
  status text,
  joined_at timestamptz,
  owner_email text,
  phone text,
  address text,
  product_count bigint,
  invoice_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if not public.is_platform_admin() then
    raise exception 'Platform administrator access required';
  end if;

  return query
    select
      b.id,
      b.name,
      b.business_type,
      b.status,
      b.created_at,
      owner_user.email::text,
      settings.phone,
      settings.address,
      coalesce(products.total, 0)::bigint,
      coalesce(invoices.total, 0)::bigint
    from public.businesses b
    left join auth.users owner_user on owner_user.id = b.owner_user_id
    left join public.business_settings settings on settings.business_id = b.id
    left join lateral (
      select count(*) as total
      from public.products p
      where p.business_id = b.id
    ) products on true
    left join lateral (
      select count(*) as total
      from public.invoices i
      where i.business_id = b.id
    ) invoices on true
    order by b.created_at desc;
end;
$$;

revoke all on function public.is_platform_admin() from public, anon;
revoke all on function public.get_platform_shop_overview() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.get_platform_shop_overview() to authenticated;
