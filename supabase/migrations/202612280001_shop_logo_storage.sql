insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'shop-logos',
  'shop-logos',
  true,
  2097151,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view shop logos" on storage.objects;
create policy "Public can view shop logos"
  on storage.objects for select to public
  using (bucket_id = 'shop-logos');

drop policy if exists "Business owners and admins can upload shop logos" on storage.objects;
create policy "Business owners and admins can upload shop logos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'shop-logos'
    and public.has_business_role((storage.foldername(name))[1]::uuid, array['owner', 'admin'])
  );

drop policy if exists "Business owners and admins can update shop logos" on storage.objects;
create policy "Business owners and admins can update shop logos"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'shop-logos'
    and public.has_business_role((storage.foldername(name))[1]::uuid, array['owner', 'admin'])
  )
  with check (
    bucket_id = 'shop-logos'
    and public.has_business_role((storage.foldername(name))[1]::uuid, array['owner', 'admin'])
  );
