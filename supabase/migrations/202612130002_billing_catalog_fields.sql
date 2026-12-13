alter table public.products
  add column if not exists image_url text,
  add column if not exists barcode text;

alter table public.categories
  add column if not exists image_url text;

create index if not exists products_business_active_idx
  on public.products (business_id, is_active, created_at desc);

create index if not exists categories_business_active_idx
  on public.categories (business_id, is_active, sort_order);
