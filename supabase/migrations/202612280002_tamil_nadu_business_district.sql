alter table public.businesses
  add column if not exists district text;

alter table public.businesses
  drop constraint if exists businesses_district_tamil_nadu_check;

alter table public.businesses
  add constraint businesses_district_tamil_nadu_check
  check (
    district is null or district in (
      'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore',
      'Dharmapuri', 'Dindigul', 'Erode', 'Kallakurichi', 'Kancheepuram',
      'Kanniyakumari', 'Karur', 'Krishnagiri', 'Madurai', 'Mayiladuthurai',
      'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai',
      'Ramanathapuram', 'Ranipet', 'Salem', 'Sivaganga', 'Tenkasi',
      'Thanjavur', 'Theni', 'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli',
      'Tirupathur', 'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur',
      'Vellore', 'Viluppuram', 'Virudhunagar'
    )
  );

grant update (district) on public.businesses to authenticated;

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

  if business_district not in (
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

  insert into public.profiles (id, full_name)
  values (
    current_user_id,
    nullif(btrim((select auth.users.raw_user_meta_data ->> 'full_name' from auth.users where auth.users.id = current_user_id)), '')
  )
  on conflict (id) do nothing;

  insert into public.businesses (name, business_type, district, owner_user_id)
  values (btrim(business_name), business_type, business_district, current_user_id)
  returning id into new_business_id;

  insert into public.business_members (business_id, user_id, role)
  values (new_business_id, current_user_id, 'owner');

  insert into public.business_settings (business_id)
  values (new_business_id);

  return new_business_id;
end;
$$;

revoke all on function public.create_business_for_current_user_with_district(text, text, text) from public, anon;
grant execute on function public.create_business_for_current_user_with_district(text, text, text) to authenticated;
