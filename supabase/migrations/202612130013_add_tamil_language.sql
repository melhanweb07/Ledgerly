alter table public.business_settings
  drop constraint if exists business_settings_language_code_check;

alter table public.business_settings
  add constraint business_settings_language_code_check
  check (language_code in ('en', 'hi', 'ta'));
