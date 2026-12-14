update public.products
set track_inventory = false
where track_inventory;

drop function if exists public.set_variant_stock(uuid, uuid, numeric);
