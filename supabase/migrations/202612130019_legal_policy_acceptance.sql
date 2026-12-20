create table if not exists public.legal_policy_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  terms_version text not null,
  privacy_policy_version text not null,
  accepted_at timestamptz not null default now(),
  unique (user_id, terms_version, privacy_policy_version)
);

alter table public.legal_policy_acceptances enable row level security;
revoke all on public.legal_policy_acceptances from public, anon, authenticated;

create or replace function public.record_legal_policy_acceptance()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  terms_version_value text := new.raw_user_meta_data ->> 'terms_version';
  privacy_version_value text := new.raw_user_meta_data ->> 'privacy_policy_version';
begin
  if new.raw_user_meta_data ->> 'legal_accepted' = 'true'
     and nullif(terms_version_value, '') is not null
     and nullif(privacy_version_value, '') is not null then
    insert into public.legal_policy_acceptances (user_id, terms_version, privacy_policy_version)
    values (new.id, terms_version_value, privacy_version_value)
    on conflict (user_id, terms_version, privacy_policy_version) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.record_legal_policy_acceptance() from public, anon, authenticated;
drop trigger if exists record_legal_policy_acceptance_after_signup on auth.users;
create trigger record_legal_policy_acceptance_after_signup
  after insert on auth.users
  for each row execute function public.record_legal_policy_acceptance();
