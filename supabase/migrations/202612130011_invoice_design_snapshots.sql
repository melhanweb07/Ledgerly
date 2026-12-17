create or replace function public.snapshot_invoice_design()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  selected_design jsonb;
begin
  select template
  into selected_design
  from public.invoice_templates
  where business_id = new.business_id
    and is_default
  order by updated_at desc
  limit 1;

  if selected_design is not null then
    new.invoice_snapshot := coalesce(new.invoice_snapshot, '{}'::jsonb)
      || jsonb_build_object('design', selected_design);
  end if;

  return new;
end;
$$;

drop trigger if exists invoices_snapshot_design on public.invoices;
create trigger invoices_snapshot_design
  before insert on public.invoices
  for each row execute function public.snapshot_invoice_design();
