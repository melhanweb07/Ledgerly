alter table public.businesses
  add column if not exists share_description text,
  add column if not exists share_image_url text,
  add column if not exists share_enabled boolean not null default false;

grant usage on schema public to anon;
grant select (id, name, business_type, share_description, share_image_url, share_enabled, status)
  on public.businesses to anon;
grant update (share_description, share_image_url, share_enabled)
  on public.businesses to authenticated;

drop policy if exists "Public can view enabled shop profiles" on public.businesses;
create policy "Public can view enabled shop profiles"
  on public.businesses for select to anon, authenticated
  using (share_enabled and status = 'active');
