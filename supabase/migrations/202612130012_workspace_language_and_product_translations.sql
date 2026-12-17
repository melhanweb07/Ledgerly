alter table public.business_settings
  add column if not exists language_code text not null default 'en'
    check (language_code in ('en', 'hi'));

alter table public.products
  add column if not exists name_translations jsonb not null default '{}'::jsonb
    check (jsonb_typeof(name_translations) = 'object');

alter table public.product_variants
  add column if not exists name_translations jsonb not null default '{}'::jsonb
    check (jsonb_typeof(name_translations) = 'object');
