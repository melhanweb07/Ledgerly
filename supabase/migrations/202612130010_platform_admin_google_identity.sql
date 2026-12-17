create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = auth.uid()
      and lower(coalesce(u.email, '')) = 'melhan922@gmail.com'
      and u.email_confirmed_at is not null
      and (
        u.raw_app_meta_data ->> 'provider' = 'google'
        or coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google'
        or exists (
          select 1
          from auth.identities i
          where i.user_id = u.id
            and i.provider = 'google'
        )
      )
  );
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;
