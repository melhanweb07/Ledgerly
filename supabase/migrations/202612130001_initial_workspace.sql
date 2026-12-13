create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  business_type text not null default 'retail'
    check (business_type in ('retail', 'grocery', 'clothing', 'restaurant', 'bakery', 'electronics', 'hardware', 'pharmacy', 'stationery', 'other')),
  owner_user_id uuid not null references public.profiles (id),
  currency_code char(3) not null default 'INR',
  status text not null default 'active' check (status in ('active', 'suspended', 'deactivated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'cashier')),
  created_at timestamptz not null default now(),
  unique (business_id, user_id),
  unique (business_id, id)
);

create table if not exists public.business_settings (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  address text,
  phone text,
  gstin text,
  tax_enabled boolean not null default false,
  invoice_prefix text not null default 'INV',
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, name)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  category_id uuid,
  name text not null check (length(btrim(name)) between 1 and 160),
  description text,
  sku text,
  selling_price numeric(12,2) not null default 0 check (selling_price >= 0),
  purchase_price numeric(12,2) check (purchase_price is null or purchase_price >= 0),
  tax_rate numeric(5,2) not null default 0 check (tax_rate between 0 and 100),
  unit text not null default 'piece',
  track_inventory boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, category_id) references public.categories (business_id, id) on delete set null
);

create unique index if not exists products_business_sku_idx
  on public.products (business_id, sku) where sku is not null;
create index if not exists products_business_name_idx on public.products (business_id, lower(name));

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  product_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 100),
  unit text not null default 'piece',
  sku text,
  barcode text,
  selling_price numeric(12,2) not null check (selling_price >= 0),
  purchase_price numeric(12,2) check (purchase_price is null or purchase_price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, product_id) references public.products (business_id, id) on delete cascade
);

create unique index if not exists product_variants_business_sku_idx
  on public.product_variants (business_id, sku) where sku is not null;
create unique index if not exists product_variants_business_barcode_idx
  on public.product_variants (business_id, barcode) where barcode is not null;

create table if not exists public.inventory (
  business_id uuid not null,
  variant_id uuid not null,
  quantity numeric(12,3) not null default 0 check (quantity >= 0),
  low_stock_threshold numeric(12,3) not null default 0 check (low_stock_threshold >= 0),
  updated_at timestamptz not null default now(),
  primary key (business_id, variant_id),
  foreign key (business_id, variant_id) references public.product_variants (business_id, id) on delete cascade
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  phone text not null,
  name text,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  unique (business_id, phone)
);

create index if not exists customers_business_phone_idx on public.customers (business_id, phone);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  invoice_number text not null,
  created_by uuid references public.profiles (id),
  customer_id uuid,
  customer_name text,
  customer_phone text,
  status text not null default 'pending' check (status in ('pending', 'paid', 'partially_refunded', 'refunded', 'void')),
  subtotal numeric(12,2) not null check (subtotal >= 0),
  discount_total numeric(12,2) not null default 0 check (discount_total >= 0),
  tax_total numeric(12,2) not null default 0 check (tax_total >= 0),
  grand_total numeric(12,2) not null check (grand_total >= 0),
  currency_code char(3) not null default 'INR',
  business_snapshot jsonb not null,
  invoice_snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique (business_id, invoice_number),
  unique (business_id, id),
  foreign key (business_id, customer_id) references public.customers (business_id, id) on delete set null
);

create index if not exists invoices_business_created_idx on public.invoices (business_id, created_at desc);
create index if not exists invoices_business_status_idx on public.invoices (business_id, status, created_at desc);

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  invoice_id uuid not null,
  product_id uuid,
  variant_id uuid,
  product_name text not null,
  variant_name text,
  sku text,
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  tax_rate numeric(5,2) not null default 0 check (tax_rate between 0 and 100),
  tax_amount numeric(12,2) not null default 0 check (tax_amount >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  unique (business_id, id),
  foreign key (business_id, invoice_id) references public.invoices (business_id, id) on delete restrict,
  foreign key (business_id, product_id) references public.products (business_id, id) on delete set null,
  foreign key (business_id, variant_id) references public.product_variants (business_id, id) on delete set null
);

create unique index if not exists invoice_items_business_id_idx on public.invoice_items (business_id, id);
create index if not exists invoice_items_invoice_idx on public.invoice_items (business_id, invoice_id);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  invoice_id uuid not null,
  payment_method text not null check (payment_method in ('cash', 'upi', 'card', 'bank_transfer', 'other')),
  amount numeric(12,2) not null check (amount > 0),
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'refunded')),
  reference text,
  confirmed_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  foreign key (business_id, invoice_id) references public.invoices (business_id, id) on delete restrict
);

create index if not exists payments_business_created_idx on public.payments (business_id, created_at desc);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  variant_id uuid not null,
  actor_id uuid references public.profiles (id),
  movement_type text not null check (movement_type in ('sale', 'purchase', 'adjustment', 'return')),
  quantity_delta numeric(12,3) not null,
  reason text,
  reference_id uuid,
  created_at timestamptz not null default now(),
  foreign key (business_id, variant_id) references public.product_variants (business_id, id) on delete restrict
);

create index if not exists stock_movements_business_created_idx on public.stock_movements (business_id, created_at desc);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete restrict,
  actor_id uuid references public.profiles (id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_business_created_idx on public.audit_logs (business_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
drop trigger if exists businesses_set_updated_at on public.businesses;
drop trigger if exists business_settings_set_updated_at on public.business_settings;
drop trigger if exists products_set_updated_at on public.products;
drop trigger if exists product_variants_set_updated_at on public.product_variants;
drop trigger if exists inventory_set_updated_at on public.inventory;
drop trigger if exists customers_set_updated_at on public.customers;
drop trigger if exists on_auth_user_created on auth.users;

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger businesses_set_updated_at before update on public.businesses
  for each row execute function public.set_updated_at();
create trigger business_settings_set_updated_at before update on public.business_settings
  for each row execute function public.set_updated_at();
create trigger products_set_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger product_variants_set_updated_at before update on public.product_variants
  for each row execute function public.set_updated_at();
create trigger inventory_set_updated_at before update on public.inventory
  for each row execute function public.set_updated_at();
create trigger customers_set_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create or replace function public.is_business_member(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.business_members member
    where member.business_id = target_business_id
      and member.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_business_role(target_business_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.business_members member
    where member.business_id = target_business_id
      and member.user_id = (select auth.uid())
      and member.role = any (allowed_roles)
  );
$$;

create or replace function public.create_business_for_current_user(business_name text, business_type text default 'retail')
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  new_business_id uuid;
begin
  if current_user_id is null then
    raise exception 'You must be signed in to create a business';
  end if;

  if length(btrim(coalesce(business_name, ''))) not between 1 and 120 then
    raise exception 'Business name must be between 1 and 120 characters';
  end if;

  if business_type not in ('retail', 'grocery', 'clothing', 'restaurant', 'bakery', 'electronics', 'hardware', 'pharmacy', 'stationery', 'other') then
    raise exception 'Choose a supported business type';
  end if;

  insert into public.profiles (id, full_name)
  values (
    current_user_id,
    nullif(btrim((select auth.users.raw_user_meta_data ->> 'full_name' from auth.users where auth.users.id = current_user_id)), '')
  )
  on conflict (id) do nothing;

  insert into public.businesses (name, business_type, owner_user_id)
  values (btrim(business_name), business_type, current_user_id)
  returning id into new_business_id;

  insert into public.business_members (business_id, user_id, role)
  values (new_business_id, current_user_id, 'owner');

  insert into public.business_settings (business_id)
  values (new_business_id);

  return new_business_id;
end;
$$;

revoke all on function public.is_business_member(uuid) from public, anon;
revoke all on function public.has_business_role(uuid, text[]) from public, anon;
revoke all on function public.create_business_for_current_user(text, text) from public, anon;
grant execute on function public.is_business_member(uuid) to authenticated;
grant execute on function public.has_business_role(uuid, text[]) to authenticated;
grant execute on function public.create_business_for_current_user(text, text) to authenticated;

alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.business_settings enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.inventory enable row level security;
alter table public.customers enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.stock_movements enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists "Profiles are visible to their account" on public.profiles;
drop policy if exists "Users can update their own profile" on public.profiles;
drop policy if exists "Business members can view their businesses" on public.businesses;
drop policy if exists "Business owners and admins can update their business" on public.businesses;
drop policy if exists "Members can view their membership and owners can manage membership visibility" on public.business_members;
drop policy if exists "Members can view business settings" on public.business_settings;
drop policy if exists "Owners and admins manage business settings" on public.business_settings;
drop policy if exists "Members can view categories" on public.categories;
drop policy if exists "Owners and admins manage categories" on public.categories;
drop policy if exists "Members can view products" on public.products;
drop policy if exists "Owners and admins manage products" on public.products;
drop policy if exists "Members can view product variants" on public.product_variants;
drop policy if exists "Owners and admins manage product variants" on public.product_variants;
drop policy if exists "Members can view inventory" on public.inventory;
drop policy if exists "Members can view customers" on public.customers;
drop policy if exists "Members can create and update customers" on public.customers;
drop policy if exists "Members can update customers" on public.customers;
drop policy if exists "Members can view invoices" on public.invoices;
drop policy if exists "Members can view invoice items" on public.invoice_items;
drop policy if exists "Members can view payments" on public.payments;
drop policy if exists "Owners and admins can view stock movements" on public.stock_movements;
drop policy if exists "Owners and admins can view audit logs" on public.audit_logs;

create policy "Profiles are visible to their account"
  on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Users can update their own profile"
  on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Business members can view their businesses"
  on public.businesses for select to authenticated using (public.is_business_member(id));
create policy "Business owners and admins can update their business"
  on public.businesses for update to authenticated
  using (public.has_business_role(id, array['owner', 'admin']))
  with check (public.has_business_role(id, array['owner', 'admin']));

create policy "Members can view their membership and owners can manage membership visibility"
  on public.business_members for select to authenticated
  using (user_id = (select auth.uid()) or public.has_business_role(business_id, array['owner', 'admin']));

create policy "Members can view business settings"
  on public.business_settings for select to authenticated using (public.is_business_member(business_id));
create policy "Owners and admins manage business settings"
  on public.business_settings for all to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']))
  with check (public.has_business_role(business_id, array['owner', 'admin']));

create policy "Members can view categories"
  on public.categories for select to authenticated using (public.is_business_member(business_id));
create policy "Owners and admins manage categories"
  on public.categories for all to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']))
  with check (public.has_business_role(business_id, array['owner', 'admin']));

create policy "Members can view products"
  on public.products for select to authenticated using (public.is_business_member(business_id));
create policy "Owners and admins manage products"
  on public.products for all to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']))
  with check (public.has_business_role(business_id, array['owner', 'admin']));

create policy "Members can view product variants"
  on public.product_variants for select to authenticated using (public.is_business_member(business_id));
create policy "Owners and admins manage product variants"
  on public.product_variants for all to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']))
  with check (public.has_business_role(business_id, array['owner', 'admin']));

create policy "Members can view inventory"
  on public.inventory for select to authenticated using (public.is_business_member(business_id));

create policy "Members can view customers"
  on public.customers for select to authenticated using (public.is_business_member(business_id));
create policy "Members can create and update customers"
  on public.customers for insert to authenticated with check (public.is_business_member(business_id));
create policy "Members can update customers"
  on public.customers for update to authenticated
  using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));

create policy "Members can view invoices"
  on public.invoices for select to authenticated using (public.is_business_member(business_id));
create policy "Members can view invoice items"
  on public.invoice_items for select to authenticated using (public.is_business_member(business_id));
create policy "Members can view payments"
  on public.payments for select to authenticated using (public.is_business_member(business_id));
create policy "Owners and admins can view stock movements"
  on public.stock_movements for select to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']));
create policy "Owners and admins can view audit logs"
  on public.audit_logs for select to authenticated
  using (public.has_business_role(business_id, array['owner', 'admin']));

grant select, insert, update, delete on
  public.profiles,
  public.businesses,
  public.business_members,
  public.business_settings,
  public.categories,
  public.products,
  public.product_variants,
  public.inventory,
  public.customers,
  public.invoices,
  public.invoice_items,
  public.payments,
  public.stock_movements,
  public.audit_logs
to authenticated;
grant usage on schema public to authenticated;
revoke all on
  public.profiles,
  public.businesses,
  public.business_members,
  public.business_settings,
  public.categories,
  public.products,
  public.product_variants,
  public.inventory,
  public.customers,
  public.invoices,
  public.invoice_items,
  public.payments,
  public.stock_movements,
  public.audit_logs
from anon;
revoke update on public.businesses from authenticated;
grant update (name, business_type, currency_code) on public.businesses to authenticated;
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

comment on table public.invoices is
  'Financial records are intentionally read-only through the client API; future billing RPCs must validate totals, stock, and payment state atomically.';
comment on table public.invoice_items is
  'Immutable item snapshots are written only by trusted transaction functions.';
comment on table public.payments is
  'Payment state is written only by trusted payment confirmation functions; a displayed QR is not proof of payment.';
comment on table public.stock_movements is
  'Inventory ledger writes are reserved for trusted transaction and adjustment functions.';
comment on table public.inventory is
  'Inventory is read-only through the client API until atomic stock adjustment and sale functions are installed.';
