export type InvoiceLayout = 'banner' | 'classic' | 'minimal'

export type InvoiceDesign = {
  primaryColor: string
  accentColor: string
  layout: InvoiceLayout
  title: string
  thankYou: string
  terms: string
  showCustomer: boolean
  showGst: boolean
}

export const DEFAULT_INVOICE_DESIGN: InvoiceDesign = {
  primaryColor: '#20704b',
  accentColor: '#eef4ef',
  layout: 'banner',
  title: 'INVOICE',
  thankYou: 'Thank you for your business.',
  terms: '',
  showCustomer: true,
  showGst: true,
}

const isHexColor = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

export function parseInvoiceDesign(value: unknown): InvoiceDesign {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return DEFAULT_INVOICE_DESIGN
  const design = value as Partial<InvoiceDesign>
  return {
    primaryColor: isHexColor(design.primaryColor) ? design.primaryColor : DEFAULT_INVOICE_DESIGN.primaryColor,
    accentColor: isHexColor(design.accentColor) ? design.accentColor : DEFAULT_INVOICE_DESIGN.accentColor,
    layout: design.layout === 'classic' || design.layout === 'minimal' ? design.layout : 'banner',
    title: typeof design.title === 'string' && design.title.trim() ? design.title.trim().slice(0, 40) : DEFAULT_INVOICE_DESIGN.title,
    thankYou: typeof design.thankYou === 'string' ? design.thankYou.slice(0, 160) : DEFAULT_INVOICE_DESIGN.thankYou,
    terms: typeof design.terms === 'string' ? design.terms.slice(0, 500) : '',
    showCustomer: typeof design.showCustomer === 'boolean' ? design.showCustomer : true,
    showGst: typeof design.showGst === 'boolean' ? design.showGst : true,
  }
}
