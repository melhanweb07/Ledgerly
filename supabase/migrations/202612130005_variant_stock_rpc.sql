create or replace function public.set_variant_stock(
  target_business_id uuid,
  target_variant_id uuid,
  target_quantity numeric
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_quantity numeric(12,3);
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if not public.has_business_role(target_business_id, array['owner', 'admin']) then
    raise exception 'Only business owners and admins can adjust stock';
  end if;
  if target_quantity is null or target_quantity < 0 then
    raise exception 'Stock quantity must be zero or greater';
  end if;
  if not exists (
    select 1
    from public.product_variants
    where id = target_variant_id
      and business_id = target_business_id
  ) then
    raise exception 'Product variant not found';
  end if;

  select quantity
  into current_quantity
  from public.inventory
  where business_id = target_business_id
    and variant_id = target_variant_id
  for update;

  insert into public.inventory (business_id, variant_id, quantity)
  values (target_business_id, target_variant_id, target_quantity)
  on conflict (business_id, variant_id)
  do update set quantity = excluded.quantity;

  if target_quantity <> coalesce(current_quantity, 0) then
    insert into public.stock_movements (
      business_id, variant_id, actor_id, movement_type, quantity_delta, reason
    ) values (
      target_business_id,
      target_variant_id,
      auth.uid(),
      'adjustment',
      target_quantity - coalesce(current_quantity, 0),
      'Stock set from product editor'
    );
  end if;
end;
$$;

revoke all on function public.set_variant_stock(uuid, uuid, numeric) from public, anon;
grant execute on function public.set_variant_stock(uuid, uuid, numeric) to authenticated;
