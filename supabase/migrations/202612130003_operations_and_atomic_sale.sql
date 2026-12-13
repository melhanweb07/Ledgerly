create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  method text not null check (method in ('cash','upi','card','bank_transfer','other')),
  label text not null,
  is_enabled boolean not null default true,
  configuration jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (business_id, method)
);

create table if not exists public.invoice_templates (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  template jsonb not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id)
);

create table if not exists public.returns (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  invoice_id uuid not null,
  actor_id uuid references public.profiles(id),
  refund_amount numeric(12,2) not null check (refund_amount >= 0),
  reason text,
  status text not null default 'completed' check (status in ('pending','completed','void')),
  created_at timestamptz not null default now(),
  unique (business_id, id),
  foreign key (business_id, invoice_id) references public.invoices(business_id,id) on delete restrict
);

create unique index if not exists invoice_items_business_id_idx
  on public.invoice_items (business_id, id);
create unique index if not exists returns_business_id_idx
  on public.returns (business_id, id);

create table if not exists public.return_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  return_id uuid not null,
  invoice_item_id uuid,
  quantity numeric(12,3) not null check (quantity > 0),
  refund_amount numeric(12,2) not null check (refund_amount >= 0),
  unique (business_id, id),
  foreign key (business_id, return_id) references public.returns(business_id,id) on delete cascade,
  foreign key (business_id, invoice_item_id) references public.invoice_items(business_id,id) on delete restrict
);

create unique index if not exists return_items_business_id_idx
  on public.return_items (business_id, id);

alter table public.businesses
  add column if not exists address text,
  add column if not exists phone text,
  add column if not exists gstin text,
  add column if not exists logo_url text,
  add column if not exists tax_enabled boolean not null default false,
  add column if not exists invoice_prefix text not null default 'INV';

alter table public.invoices
  add column if not exists idempotency_key text;
create unique index if not exists invoices_business_idempotency_idx
  on public.invoices (business_id, idempotency_key) where idempotency_key is not null;

alter table public.payment_methods enable row level security;
alter table public.invoice_templates enable row level security;
alter table public.returns enable row level security;
alter table public.return_items enable row level security;

drop policy if exists "Members view payment methods" on public.payment_methods;
drop policy if exists "Owners configure payment methods" on public.payment_methods;
drop policy if exists "Members view invoice templates" on public.invoice_templates;
drop policy if exists "Owners configure invoice templates" on public.invoice_templates;
drop policy if exists "Members view returns" on public.returns;
drop policy if exists "Members view return items" on public.return_items;

create policy "Members view payment methods"
  on public.payment_methods for select to authenticated
  using (public.is_business_member(business_id));
create policy "Owners configure payment methods"
  on public.payment_methods for all to authenticated
  using (public.has_business_role(business_id,array['owner','admin']))
  with check (public.has_business_role(business_id,array['owner','admin']));

create policy "Members view invoice templates"
  on public.invoice_templates for select to authenticated
  using (public.is_business_member(business_id));
create policy "Owners configure invoice templates"
  on public.invoice_templates for all to authenticated
  using (public.has_business_role(business_id,array['owner','admin']))
  with check (public.has_business_role(business_id,array['owner','admin']));

create policy "Members view returns"
  on public.returns for select to authenticated
  using (public.is_business_member(business_id));
create policy "Members view return items"
  on public.return_items for select to authenticated
  using (public.is_business_member(business_id));

grant select,insert,update,delete on
  public.payment_methods,
  public.invoice_templates,
  public.returns,
  public.return_items
to authenticated;
revoke all on
  public.payment_methods,
  public.invoice_templates,
  public.returns,
  public.return_items
from anon;

create or replace function public.create_sale(
  target_business_id uuid,
  cart_items jsonb,
  customer_name text default null,
  customer_phone text default null,
  customer_email text default null,
  payment_method text default 'cash',
  amount_received numeric default null,
  payment_reference text default null,
  idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  existing_invoice record;
  business record;
  customer record;
  item jsonb;
  variant record;
  product record;
  sale_quantity numeric;
  unit_price numeric;
  discount_amount numeric;
  tax_rate numeric;
  tax_amount numeric;
  line_total numeric;
  subtotal_amount numeric := 0;
  discount_total numeric := 0;
  tax_total numeric := 0;
  grand_total numeric := 0;
  invoice record;
  invoice_number text;
  today_count integer;
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  if not public.is_business_member(target_business_id) then raise exception 'You do not belong to this business'; end if;
  if payment_method not in ('cash','upi','card','bank_transfer','other') then raise exception 'Unsupported payment method'; end if;
  if cart_items is null or jsonb_typeof(cart_items) <> 'array' or jsonb_array_length(cart_items) = 0 then raise exception 'Cart is empty'; end if;
  if idempotency_key is not null then
    select * into existing_invoice
    from public.invoices as invoice_record
    where invoice_record.business_id = target_business_id
      and invoice_record.idempotency_key = create_sale.idempotency_key;
    if found then
      return jsonb_build_object('invoice_id', existing_invoice.id, 'invoice_number', existing_invoice.invoice_number, 'duplicate', true);
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext(target_business_id::text));
  if idempotency_key is not null then
    select * into existing_invoice
    from public.invoices as invoice_record
    where invoice_record.business_id = target_business_id
      and invoice_record.idempotency_key = create_sale.idempotency_key;
    if found then
      return jsonb_build_object('invoice_id', existing_invoice.id, 'invoice_number', existing_invoice.invoice_number, 'duplicate', true);
    end if;
  end if;

  select * into business from public.businesses where id = target_business_id;

  if nullif(btrim(coalesce(customer_phone,'')), '') is not null then
    insert into public.customers (business_id,phone,name,email)
    values (target_business_id,btrim(customer_phone),nullif(btrim(coalesce(customer_name,'')),''),nullif(btrim(coalesce(customer_email,'')),''))
    on conflict (business_id,phone) do update
      set name = coalesce(excluded.name,public.customers.name),
          email = coalesce(excluded.email,public.customers.email),
          updated_at = now()
    returning * into customer;
  end if;

  for item in select * from jsonb_array_elements(cart_items)
  loop
    sale_quantity := nullif(item->>'quantity','')::numeric;
    unit_price := nullif(item->>'unit_price','')::numeric;
    discount_amount := coalesce(nullif(item->>'discount_amount','')::numeric,0);
    tax_rate := coalesce(nullif(item->>'tax_rate','')::numeric,0);
    if sale_quantity is null or sale_quantity <= 0 then raise exception 'Invalid quantity'; end if;
    if unit_price is null or unit_price < 0 then raise exception 'Invalid unit price'; end if;
    if discount_amount < 0 or discount_amount > unit_price * sale_quantity then raise exception 'Invalid discount'; end if;

    if nullif(item->>'variant_id','') is not null then
      select v.*, p.name as product_name, p.purchase_price as product_purchase_price
      into variant
      from public.product_variants v
      join public.products p on p.id=v.product_id and p.business_id=v.business_id
      where v.id=(item->>'variant_id')::uuid and v.business_id=target_business_id;
      if not found then raise exception 'Product variant not found'; end if;
      select * into product from public.products
      where id=variant.product_id and business_id=target_business_id;
      if not variant.is_active or not product.is_active then raise exception 'Product is inactive'; end if;

      if product.track_inventory then
        perform 1 from public.inventory inv
        where inv.business_id=target_business_id and inv.variant_id=variant.id and inv.quantity >= sale_quantity;
        if not found then raise exception 'Insufficient stock for %',variant.name; end if;
        update public.inventory inv set quantity=inv.quantity-sale_quantity
        where business_id=target_business_id and variant_id=variant.id;
      end if;

      tax_amount := round(((unit_price*sale_quantity)-discount_amount)*tax_rate/100,2);
      line_total := round((unit_price*sale_quantity)-discount_amount+tax_amount,2);
      subtotal_amount := subtotal_amount+round(unit_price*sale_quantity,2);
      discount_total := discount_total+round(discount_amount,2);
      tax_total := tax_total+tax_amount;
      grand_total := grand_total+line_total;

      -- invoice item is inserted after invoice number creation below
    else
      raise exception 'Only base product variant sales are not supported; configure a variant';
    end if;
  end loop;

  select count(*) into today_count from public.invoices
  where business_id=target_business_id and created_at>=date_trunc('day',now());
  invoice_number := coalesce(business.invoice_prefix,'INV')||'-'||to_char(now(),'YYMMDD')||'-'||lpad((today_count+1)::text,4,'0');

  insert into public.invoices (
    business_id,invoice_number,created_by,customer_id,customer_name,customer_phone,status,
    subtotal,discount_total,tax_total,grand_total,currency_code,business_snapshot,invoice_snapshot,idempotency_key
  ) values (
    target_business_id,invoice_number,current_user_id,customer.id,customer_name,customer_phone,'paid',
    round(subtotal_amount,2),round(discount_total,2),round(tax_total,2),round(grand_total,2),'INR',
    jsonb_build_object('name',business.name,'address',business.address,'phone',business.phone,'gstin',business.gstin,'logo_url',business.logo_url),
    jsonb_build_object('created_at',now()),
    idempotency_key
  ) returning * into invoice;

  for item in select * from jsonb_array_elements(cart_items)
  loop
    sale_quantity := (item->>'quantity')::numeric;
    unit_price := (item->>'unit_price')::numeric;
    discount_amount := coalesce(nullif(item->>'discount_amount','')::numeric,0);
    tax_rate := coalesce(nullif(item->>'tax_rate','')::numeric,0);
    tax_amount := round(((unit_price*sale_quantity)-discount_amount)*tax_rate/100,2);
    line_total := round((unit_price*sale_quantity)-discount_amount+tax_amount,2);

    select v.*, p.name as product_name
    into variant
    from public.product_variants v join public.products p
      on p.id=v.product_id and p.business_id=v.business_id
    where v.id=(item->>'variant_id')::uuid and v.business_id=target_business_id;

    insert into public.invoice_items (
      business_id,invoice_id,product_id,variant_id,product_name,variant_name,sku,
      quantity,unit_price,discount_amount,tax_rate,tax_amount,line_total
    ) values (
      target_business_id,invoice.id,variant.product_id,variant.id,variant.product_name,variant.name,variant.sku,
      sale_quantity,unit_price,discount_amount,tax_rate,tax_amount,line_total
    );

    insert into public.stock_movements (
      business_id,variant_id,actor_id,movement_type,quantity_delta,reason,reference_id
    ) values (
      target_business_id,variant.id,current_user_id,'sale',-sale_quantity,'Customer sale',invoice.id
    );
  end loop;

  insert into public.payments (
    business_id,invoice_id,payment_method,amount,status,reference,confirmed_by
  ) values (
    target_business_id,invoice.id,payment_method,
    coalesce(amount_received,grand_total),
    case when payment_method='upi' then 'pending' else 'succeeded' end,
    payment_reference,current_user_id
  );

  insert into public.audit_logs (business_id,actor_id,action,entity_type,entity_id,details)
  values (target_business_id,current_user_id,'sale.created','invoice',invoice.id,
    jsonb_build_object('payment_method',payment_method,'grand_total',grand_total,'idempotency_key',idempotency_key));

  return jsonb_build_object(
    'invoice_id',invoice.id,'invoice_number',invoice.invoice_number,
    'subtotal',round(subtotal_amount,2),'discount_total',round(discount_total,2),
    'tax_total',round(tax_total,2),'grand_total',round(grand_total,2),'duplicate',false
  );
end;
$$;

revoke all on function public.create_sale(uuid,jsonb,text,text,text,text,numeric,text,text) from public,anon;
grant execute on function public.create_sale(uuid,jsonb,text,text,text,text,numeric,text,text) to authenticated;
