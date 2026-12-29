alter table public.businesses
  add column if not exists custom_business_type text
  check (custom_business_type is null or length(btrim(custom_business_type)) between 1 and 100);

grant update (custom_business_type) on public.businesses to authenticated;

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
  saved_business_type text;
  saved_custom_business_type text;
begin
  if current_user_id is null then
    raise exception 'You must be signed in to create a business';
  end if;

  if length(btrim(coalesce(business_name, ''))) not between 1 and 120 then
    raise exception 'Business name must be between 1 and 120 characters';
  end if;

  if business_type like 'custom:%' then
    saved_custom_business_type := btrim(substring(business_type from 8));
    if length(saved_custom_business_type) not between 1 and 100 then
      raise exception 'Describe your business type using 1 to 100 characters';
    end if;
    saved_business_type := 'other';
  elsif business_type in ('retail', 'grocery', 'chicken', 'clothing', 'restaurant', 'bakery', 'electronics', 'hardware', 'pharmacy', 'stationery', 'other') then
    saved_business_type := business_type;
    saved_custom_business_type := null;
  else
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

  insert into public.businesses (name, business_type, custom_business_type, state, district, owner_user_id)
  values (
    btrim(business_name),
    saved_business_type,
    saved_custom_business_type,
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
