grant update (
  name,
  business_type,
  currency_code,
  address,
  phone,
  gstin,
  logo_url,
  tax_enabled,
  invoice_prefix
)
on public.businesses
to authenticated;
