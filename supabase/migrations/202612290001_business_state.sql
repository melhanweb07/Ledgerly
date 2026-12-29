alter table public.businesses
  add column if not exists state text;

grant update (state) on public.businesses to authenticated;

create or replace function public.create_business_for_current_user_with_location(
  business_name text,
  business_type text,
  business_state text,
  business_district text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  new_business_id uuid;
  normalized_state text := lower(regexp_replace(btrim(coalesce(business_state, '')), '[[:space:]-]+', '', 'g'));
  saved_district text;
begin
  if current_user_id is null then
    raise exception 'You must be signed in to create a business';
  end if;

  if length(btrim(coalesce(business_name, ''))) not between 1 and 120 then
    raise exception 'Business name must be between 1 and 120 characters';
  end if;

  if business_type is null or business_type not in ('retail', 'grocery', 'clothing', 'restaurant', 'bakery', 'electronics', 'hardware', 'pharmacy', 'stationery', 'other') then
    raise exception 'Choose a supported business type';
  end if;

  if length(btrim(coalesce(business_state, ''))) not between 1 and 100 then
    raise exception 'Enter a valid state';
  end if;

  if normalized_state = 'tamilnadu' then
    if business_district is null or business_district not in (
      'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore',
      'Dharmapuri', 'Dindigul', 'Erode', 'Kallakurichi', 'Kancheepuram',
      'Kanniyakumari', 'Karur', 'Krishnagiri', 'Madurai', 'Mayiladuthurai',
      'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai',
      'Ramanathapuram', 'Ranipet', 'Salem', 'Sivaganga', 'Tenkasi',
      'Thanjavur', 'Theni', 'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli',
      'Tirupathur', 'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur',
      'Vellore', 'Viluppuram', 'Virudhunagar'
    ) then
      raise exception 'Choose a valid Tamil Nadu district';
    end if;
    saved_district := business_district;
  else
    saved_district := null;
  end if;

  insert into public.profiles (id, full_name)
  values (
    current_user_id,
    nullif(btrim((select auth.users.raw_user_meta_data ->> 'full_name' from auth.users where auth.users.id = current_user_id)), '')
  )
  on conflict (id) do nothing;

  insert into public.businesses (name, business_type, state, district, owner_user_id)
  values (
    btrim(business_name),
    business_type,
    case when normalized_state = 'tamilnadu' then 'Tamil Nadu' else btrim(business_state) end,
    saved_district,
    current_user_id
  )
  returning id into new_business_id;

  insert into public.business_members (business_id, user_id, role)
  values (new_business_id, current_user_id, 'owner');

  insert into public.business_settings (business_id)
  values (new_business_id);

  return new_business_id;
end;
$$;

revoke all on function public.create_business_for_current_user_with_location(text, text, text, text) from public, anon;
grant execute on function public.create_business_for_current_user_with_location(text, text, text, text) to authenticated;

create or replace function public.create_business_for_current_user_with_district(
  business_name text,
  business_type text,
  business_district text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  return public.create_business_for_current_user_with_location(
    business_name,
    business_type,
    'Tamil Nadu',
    business_district
  );
end;
$$;

create or replace function public.get_platform_shop_overview()
returns table (
  business_id uuid,
  shop_name text,
  business_type text,
  status text,
  joined_at timestamptz,
  subscription_expires_at timestamptz,
  owner_name text,
  owner_email text,
  district text,
  phone text,
  address text,
  product_count bigint,
  invoice_count bigint,
  order_count bigint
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
      b.subscription_expires_at,
      profile.full_name,
      owner_user.email::text,
      coalesce(b.district, b.state),
      settings.phone,
      settings.address,
      coalesce(products.total, 0)::bigint,
      coalesce(invoices.total, 0)::bigint,
      coalesce(orders.total, 0)::bigint
    from public.businesses b
    left join auth.users owner_user on owner_user.id = b.owner_user_id
    left join public.profiles profile on profile.id = b.owner_user_id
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
    left join lateral (
      select count(*) as total
      from public.public_shop_orders o
      where o.business_id = b.id
    ) orders on true
    order by b.created_at desc;
end;
$$;
