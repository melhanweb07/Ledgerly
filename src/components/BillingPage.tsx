import { useEffect, useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import {
  ArrowLeft, ArrowRight, Banknote, Check, ChevronDown, FileText, Minus, PackageSearch,
  MessageCircle, Plus, Printer, Search, ShoppingBag, Smartphone, Trash2, WalletCards, X,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useCartStore, type CartItem } from '../store/cartStore'
import { createInvoicePdfBlob, downloadInvoicePdf, type InvoiceLine } from '../lib/invoicePdf'
import { DEFAULT_INVOICE_DESIGN, parseInvoiceDesign, type InvoiceDesign } from '../lib/invoiceDesign'
import { localeForLanguage, useLanguage } from '../i18n/LanguageContext'
import ProductImageAttribution from './ProductImageAttribution'

type Category = { id: string; name: string }
type VariantRow = {
  id: string
  name: string
  unit: string
  sku: string | null
  barcode: string | null
  selling_price: number
  purchase_price: number | null
  is_active: boolean
}
type ProductRow = {
  id: string
  name: string
  description: string | null
  sku: string | null
  selling_price: number
  unit: string
  tax_rate: number
  is_active: boolean
  image_url: string | null

  category_id: string | null
  categories: { id: string; name: string } | null
  product_variants: VariantRow[] | null
}

type Props = { businessId: string; businessName: string }

export default function BillingPage({ businessId, businessName }: Props) {
  const navigate = useNavigate()
  const [products, setProducts] = useState<ProductRow[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('recent')
  const [cartOpen, setCartOpen] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const { language, t } = useLanguage()
  const [subscriptionActive, setSubscriptionActive] = useState(false)
  const [subscriptionChecked, setSubscriptionChecked] = useState(false)
  const [subscriptionError, setSubscriptionError] = useState('')
  const items = useCartStore((state) => state.items)
  const addItem = useCartStore((state) => state.addItem)

  useEffect(() => {
    let active = true
    if (!supabase) {
      setLoading(false)
      setError('Supabase is not configured. Add your project credentials to continue.')
      return
    }

    void Promise.all([
      supabase
        .from('products')
        .select('id,name,description,sku,selling_price,unit,tax_rate,is_active,image_url,category_id,categories(id,name),product_variants(id,name,unit,sku,barcode,selling_price,purchase_price,is_active)')
        .eq('business_id', businessId)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('categories')
        .select('id,name')
        .eq('business_id', businessId)
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
    ]).then(([productResult, categoryResult]) => {
      if (!active) return
      if (productResult.error) setError(productResult.error.message)
      else setProducts(((productResult.data ?? []) as unknown as Array<Omit<ProductRow, 'categories'> & {
        categories: { id: string; name: string }[] | { id: string; name: string } | null
      }>).map((product) => ({
        ...product,
        categories: Array.isArray(product.categories) ? product.categories[0] ?? null : product.categories,
      })))
      if (categoryResult.error) setError(categoryResult.error.message)
      else setCategories((categoryResult.data ?? []) as Category[])
      setLoading(false)
    })

    return () => { active = false }
  }, [businessId])

  useEffect(() => {
    let active = true
    setSubscriptionChecked(false)
    setSubscriptionActive(false)
    setSubscriptionError('')
    if (!supabase) {
      setSubscriptionChecked(true)
      return
    }
    void supabase.from('businesses')
      .select('subscription_expires_at')
      .eq('id', businessId)
      .maybeSingle()
      .then(({ data, error: resultError }) => {
        if (!active) return
        if (resultError) setSubscriptionError(resultError.message)
        else {
          setSubscriptionError('')
          setSubscriptionActive(Boolean(data?.subscription_expires_at && new Date(data.subscription_expires_at).getTime() > Date.now()))
        }
        setSubscriptionChecked(true)
      })
    return () => { active = false }
  }, [businessId])

  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase()
    let result = products.filter((product) => {
      const matchesCategory = category === 'all' || product.category_id === category
      const matchesSearch = !term || [
        product.name,
        product.sku,
        product.description,
        product.categories?.name,
        ...(product.product_variants?.flatMap((variant) => [variant.name, variant.sku, variant.barcode]) ?? []),
      ].some((value) => value?.toLowerCase().includes(term))
      return matchesCategory && matchesSearch
    })
    if (sort === 'price-low') result = [...result].sort((a, b) => a.selling_price - b.selling_price)
    if (sort === 'price-high') result = [...result].sort((a, b) => b.selling_price - a.selling_price)
    return result
  }, [products, search, category, sort, language])

  function addProduct(product: ProductRow, variant: VariantRow | null) {
    const item: Omit<CartItem, 'quantity'> = {
      key: `${product.id}:${variant?.id ?? 'base'}`,
      productId: product.id,
      variantId: variant?.id ?? null,
      name: product.name,
      variantName: variant?.name ?? null,
      unit: variant?.unit ?? product.unit,
      sku: variant?.sku ?? product.sku,
      price: variant ? Number(variant.selling_price) : Number(product.selling_price),
      taxRate: Number(product.tax_rate),
      stock: null,
      imageUrl: null,
    }
    addItem(item)
  }

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <div className="billing-page">
      <header className="billing-header">
        <div className="billing-shop"><span className="billing-logo">{businessName.slice(0, 1).toUpperCase()}</span><div><span>Billing at</span><strong>{businessName}</strong></div></div>
        <div className="billing-search"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Search by name, SKU or barcode')} /><kbd>⌘ K</kbd></div>
        <button className="billing-cart-button" onClick={() => setCartOpen(true)}><ShoppingBag size={18} /><span>{t('Cart')}</span>{itemCount > 0 && <b>{itemCount}</b>}</button>
      </header>
      {subscriptionChecked && !subscriptionActive && <div className="billing-subscription-notice"><span><strong>{t('Subscription required to create invoices')}</strong><small>{subscriptionError || t('Choose ₹299 for up to 50 products, ₹370 for up to 70, or ₹530 for up to 130 products. Each plan includes 30 days of billing.')}</small></span><button className="button button-primary" onClick={() => navigate('/app/subscription')}>{t('View plan')}</button></div>}

      <div className="billing-toolbar">
        <div className="category-pills" aria-label={t('Product categories')}>
        <button className={category === 'all' ? 'category-pill active' : 'category-pill'} onClick={() => setCategory('all')}>{t('All products')}</button>
          {categories.map((entry) => <button key={entry.id} className={category === entry.id ? 'category-pill active' : 'category-pill'} onClick={() => setCategory(entry.id)}>{entry.name}</button>)}
        </div>
        <label className="sort-control"><span>{t('Sort')}</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="recent">{t('Recently added')}</option><option value="price-low">{t('Price: low to high')}</option><option value="price-high">{t('Price: high to low')}</option></select><ChevronDown size={13} /></label>
      </div>

      {error ? (
        <div className="billing-state billing-error"><PackageSearch size={26} /><h2>{t('Catalog unavailable')}</h2><p>{error}</p></div>
      ) : loading ? (
        <div className="product-grid">{Array.from({ length: 8 }).map((_, index) => <div className="product-skeleton" key={index}><span /><i /><i /><b /></div>)}</div>
      ) : visibleProducts.length === 0 ? (
        <div className="billing-state"><span className="billing-state-icon"><PackageSearch size={24} /></span><h2>{products.length === 0 ? t('Add your first product') : t('No products found')}</h2><p>{products.length === 0 ? t('Products from your product catalog will appear here for fast billing.') : t('Try another search or category.')}</p></div>
      ) : (
        <div className="product-grid">
          {visibleProducts.map((product) => (
            <ProductCard key={product.id} product={product} onAdd={addProduct} />
          ))}
        </div>
      )}

      {itemCount > 0 && <button className="floating-cart" onClick={() => setCartOpen(true)}><span className="floating-cart-count">{itemCount}</span><span><small>{t('View cart')}</small><strong>{formatCurrency(useCartStore.getState().grandTotal(), language)}</strong></span><ArrowRight size={18} /></button>}

      {cartOpen && <CartReview
        onClose={() => setCartOpen(false)}
        onCheckout={() => {
          setCartOpen(false)
          if (subscriptionActive) setCheckoutOpen(true)
          else navigate('/app/subscription')
        }}
        subscriptionActive={subscriptionActive}
        subscriptionChecked={subscriptionChecked}
      />}
      {checkoutOpen && <CheckoutPage businessId={businessId} businessName={businessName} onClose={() => setCheckoutOpen(false)} />}
    </div>
  )
}

function ProductCard({ product, onAdd }: { product: ProductRow; onAdd: (product: ProductRow, variant: VariantRow | null) => void }) {
  const { language, t } = useLanguage()
  const variants = product.product_variants?.filter((variant) => variant.is_active) ?? []
  const [selectedVariantId, setSelectedVariantId] = useState(variants[0]?.id ?? '')
  const selectedVariant = variants.find((variant) => variant.id === selectedVariantId) ?? null
  const price = selectedVariant ? Number(selectedVariant.selling_price) : Number(product.selling_price)

  return (
    <article className="product-card">
      {product.image_url && <div className="product-card-image"><img src={product.image_url} alt="" loading="lazy" /><div className="product-card-image-copy"><span className="product-category">{product.categories?.name ?? t('Uncategorized')}</span><h3>{product.name}</h3></div></div>}
      <div className="product-card-body">
        {product.image_url && <ProductImageAttribution imageUrl={product.image_url} />}
        {!product.image_url && <><span className="product-category">{product.categories?.name ?? t('Uncategorized')}</span><h3>{product.name}</h3></>}
        {variants.length > 1 ? (
          <label className="variant-select"><select value={selectedVariantId} onChange={(event) => setSelectedVariantId(event.target.value)}>{variants.map((variant) => <option value={variant.id} key={variant.id}>{variant.name} — {formatCurrency(Number(variant.selling_price), language)}</option>)}</select><ChevronDown size={13} /></label>
        ) : <p className="product-unit">{selectedVariant?.name ?? product.unit}</p>}
        <div className="product-card-footer"><strong>{formatCurrency(price, language)}</strong><button onClick={() => onAdd(product, selectedVariant)}><Plus size={16} /> {t('Add')}</button></div>
      </div>
    </article>
  )
}

function CartReview({ onClose, onCheckout, subscriptionActive, subscriptionChecked }: { onClose: () => void; onCheckout: () => void; subscriptionActive: boolean; subscriptionChecked: boolean }) {
  const { language, t } = useLanguage()
  const items = useCartStore((state) => state.items)
  const setQuantity = useCartStore((state) => state.setQuantity)
  const removeItem = useCartStore((state) => state.removeItem)
  const setDiscountPercent = useCartStore((state) => state.setDiscountPercent)
  const discountPercent = useCartStore((state) => state.discountPercent)
  const subtotal = useCartStore((state) => state.subtotal())
  const discount = useCartStore((state) => state.discountTotal())
  const tax = useCartStore((state) => state.taxTotal())
  const total = useCartStore((state) => state.grandTotal())

  return (
    <div className="drawer-layer" role="dialog" aria-modal="true" aria-label="Cart review">
      <button className="drawer-backdrop" onClick={onClose} aria-label="Close cart" />
      <aside className="cart-drawer">
        <header className="drawer-header"><div><p className="eyebrow muted">{t('CURRENT BILL')}</p><h2>{t('Your cart')} <span>{items.length} {t('items')}</span></h2></div><button className="icon-button" onClick={onClose} aria-label={t('Close cart')}><X size={18} /></button></header>
        {items.length === 0 ? (
          <div className="cart-empty"><span><ShoppingBag size={24} /></span><h3>{t('Your cart is empty')}</h3><p>{t('Add a product to start this bill.')}</p></div>
        ) : (
          <>
            <div className="cart-items">{items.map((item) => <div className="cart-item" key={item.key}><div className="cart-item-image">{item.imageUrl ? <img src={item.imageUrl} alt="" /> : <ShoppingBag size={17} />}</div><div className="cart-item-details"><strong>{item.name}</strong><span>{item.variantName ?? item.unit}</span><b>{formatCurrency(item.price, language)}</b></div><div className="quantity-control"><button onClick={() => item.quantity > 1 ? setQuantity(item.key, item.quantity - 1) : removeItem(item.key)} aria-label="Decrease quantity"><Minus size={13} /></button><span>{item.quantity}</span><button onClick={() => setQuantity(item.key, item.quantity + 1)} aria-label="Increase quantity"><Plus size={13} /></button></div><button className="remove-item" onClick={() => removeItem(item.key)} aria-label={`${t('Remove')} ${item.name}`}><Trash2 size={15} /></button></div>)}</div>
            <div className="cart-summary">
              <label className="overall-discount"><span>{t('Overall discount')}</span><div><input type="number" min="0" max="100" step="0.5" value={discountPercent} onChange={(event) => setDiscountPercent(Number(event.target.value))} /><b>%</b></div></label>
              <dl><div><dt>{t('Subtotal')}</dt><dd>{formatCurrency(subtotal, language)}</dd></div>{discount > 0 && <div className="discount-line"><dt>{t('Discount')}</dt><dd>− {formatCurrency(discount, language)}</dd></div>}<div><dt>{t('Tax')}</dt><dd>{formatCurrency(tax, language)}</dd></div><div className="total-line"><dt>{t('Total payable')}</dt><dd>{formatCurrency(total, language)}</dd></div></dl>
            </div>
          </>
        )}
        <footer className="drawer-footer"><button className="button button-secondary" onClick={onClose}><ArrowLeft size={16} /> {t('Continue shopping')}</button><button className="button button-primary" disabled={items.length === 0 || !subscriptionChecked} onClick={onCheckout}>{subscriptionActive ? t('Proceed to checkout') : t('Activate billing')} <ArrowRight size={16} /></button></footer>
      </aside>
    </div>
  )
}

function CheckoutPage({ businessId, businessName, onClose }: { businessId: string; businessName: string; onClose: () => void }) {
  const { language, t } = useLanguage()
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerSuggestions, setCustomerSuggestions] = useState<Array<{ id: string; name: string | null; phone: string }>>([])
  const [selectedCustomerPhone, setSelectedCustomerPhone] = useState('')
  const [customerLookupError, setCustomerLookupError] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card' | 'bank'>('cash')
  const [cashReceived, setCashReceived] = useState('')
  const [paymentReference, setPaymentReference] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sharingInvoice, setSharingInvoice] = useState(false)
  const [shareMessage, setShareMessage] = useState('')
  const [invoiceGenerated, setInvoiceGenerated] = useState(false)
  const [completed, setCompleted] = useState<{
    invoiceId: string
    invoiceNumber: string
    duplicate: boolean
    total: number
    subtotal: number
    discount: number
    tax: number
    items: InvoiceLine[]
    business: { name: string; address: string | null; phone: string | null; gstin: string | null; logo_url: string | null }
    design: InvoiceDesign
    paymentMethod: string
    paymentStatus: string
    amountReceived: number
    change: number
    customerName: string | null
    customerPhone: string | null
    createdAt: string
  } | null>(null)
  const total = useCartStore((state) => state.grandTotal())
  const items = useCartStore((state) => state.items)
  const discountPercent = useCartStore((state) => state.discountPercent)
  const clearCart = useCartStore((state) => state.clear)
  const cash = Number(cashReceived || 0)
  const balance = cash - total
  const [upiId, setUpiId] = useState('')
  const [businessSnapshot, setBusinessSnapshot] = useState<{ name: string; address: string | null; phone: string | null; gstin: string | null; logo_url: string | null }>({
    name: businessName, address: null, phone: null, gstin: null, logo_url: null,
  })
  const [invoiceDesign, setInvoiceDesign] = useState<InvoiceDesign>(DEFAULT_INVOICE_DESIGN)

  useEffect(() => {
    if (!supabase) return
    let active = true
    void Promise.all([
      supabase.from('payment_methods').select('configuration').eq('business_id', businessId).eq('method', 'upi').maybeSingle(),
      supabase.from('businesses').select('name,address,phone,gstin,logo_url').eq('id', businessId).maybeSingle(),
      supabase.from('invoice_templates').select('template').eq('business_id', businessId).eq('is_default', true).order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    ]).then(([paymentResult, businessResult, templateResult]) => {
      if (!active) return
      setUpiId((paymentResult.data?.configuration as { upi_id?: string } | null)?.upi_id ?? '')
      if (businessResult.data) {
        setBusinessSnapshot({
          name: businessResult.data.name,
          address: businessResult.data.address,
          phone: businessResult.data.phone,
          gstin: businessResult.data.gstin,
          logo_url: businessResult.data.logo_url,
        })
      }
      if (templateResult.data?.template) setInvoiceDesign(parseInvoiceDesign(templateResult.data.template))
    })
    return () => { active = false }
  }, [businessId])

  useEffect(() => {
    let active = true
    const client = supabase
    const phoneDigits = customerPhone.replace(/\D/g, '')
    if (!client || phoneDigits.length < 3 || customerPhone === selectedCustomerPhone) {
      setCustomerSuggestions([])
      setCustomerLookupError('')
      return
    }

    const timeout = window.setTimeout(async () => {
      const searchPattern = `%${phoneDigits.split('').join('%')}%`
      const { data, error: lookupError } = await client
        .from('customers')
        .select('id,name,phone')
        .eq('business_id', businessId)
        .ilike('phone', searchPattern)
        .limit(8)
      if (!active) return
      if (lookupError) {
        setCustomerSuggestions([])
        setCustomerLookupError(lookupError.message)
        return
      }

      const matches = data ?? []
      matches.sort((a, b) => {
        const aStartsWithQuery = a.phone.replace(/\D/g, '').startsWith(phoneDigits)
        const bStartsWithQuery = b.phone.replace(/\D/g, '').startsWith(phoneDigits)
        return Number(bStartsWithQuery) - Number(aStartsWithQuery)
      })
      setCustomerLookupError('')
      setCustomerSuggestions(matches)
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timeout)
    }
  }, [businessId, customerPhone, selectedCustomerPhone])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) {
      setError('Supabase is not configured.')
      return
    }
    if (paymentMethod === 'cash' && cash < total) {
      setError('Cash received is less than the payable amount.')
      return
    }
    setBusy(true)
    setError('')
    const soldItems: InvoiceLine[] = items.map((item) => {
      const lineSubtotal = Math.round((item.price * item.quantity + Number.EPSILON) * 100) / 100
      const lineDiscount = Math.round((lineSubtotal * discountPercent / 100 + Number.EPSILON) * 100) / 100
      const lineTax = Math.round(((lineSubtotal - lineDiscount) * item.taxRate / 100 + Number.EPSILON) * 100) / 100
      return {
        product_name: item.name,
        variant_name: item.variantName,
        sku: item.sku,
        quantity: item.quantity,
        unit_price: item.price,
        discount_amount: lineDiscount,
        tax_rate: item.taxRate,
        tax_amount: lineTax,
        line_total: Math.round((lineSubtotal - lineDiscount + lineTax + Number.EPSILON) * 100) / 100,
      }
    })
    const saleSubtotal = Math.round(soldItems.reduce((sum, item) => sum + Math.round((item.unit_price * item.quantity + Number.EPSILON) * 100) / 100, 0) * 100) / 100
    const saleDiscount = Math.round(soldItems.reduce((sum, item) => sum + item.discount_amount, 0) * 100) / 100
    const saleTax = Math.round(soldItems.reduce((sum, item) => sum + item.tax_amount, 0) * 100) / 100
    const saleBusiness = { ...businessSnapshot }
    const saleCustomerName = customerName || null
    const saleCustomerPhone = customerPhone || null
    const salePaymentMethod = paymentMethod === 'bank' ? 'bank_transfer' : paymentMethod
    const saleAmountReceived = paymentMethod === 'cash' ? cash : total
    const saleChange = paymentMethod === 'cash' ? Math.max(0, cash - total) : 0
    const createdAt = new Date().toISOString()
    const idempotencyKey = crypto.randomUUID()
    const result = await supabase.rpc('create_sale', {
      target_business_id: businessId,
      cart_items: items.map((item, index) => ({
        variant_id: item.variantId,
        quantity: item.quantity,
        unit_price: item.price,
        discount_amount: soldItems[index].discount_amount,
        tax_rate: item.taxRate,
      })),
      customer_name: customerName || null,
      customer_phone: customerPhone || null,
      customer_email: null,
      payment_method: salePaymentMethod,
      amount_received: saleAmountReceived,
      payment_reference: paymentReference || null,
      idempotency_key: idempotencyKey,
    })
    setBusy(false)
    if (result.error) {
      setError(result.error.message)
      return
    }
    const data = result.data as { invoice_id: string; invoice_number: string; duplicate: boolean; grand_total: number }
    setCompleted({
      invoiceId: data.invoice_id,
      invoiceNumber: data.invoice_number,
      duplicate: data.duplicate,
      total: data.grand_total,
      subtotal: saleSubtotal,
      discount: saleDiscount,
      tax: saleTax,
      items: soldItems,
      business: saleBusiness,
      design: invoiceDesign,
      paymentMethod: salePaymentMethod,
      paymentStatus: salePaymentMethod === 'upi' ? 'pending' : 'succeeded',
      amountReceived: saleAmountReceived,
      change: saleChange,
      customerName: saleCustomerName,
      customerPhone: saleCustomerPhone,
      createdAt,
    })
    clearCart()
  }

  function getInvoicePdfData() {
    if (!completed) return
    return {
      business: completed.business,
      invoiceNumber: completed.invoiceNumber,
      date: completed.createdAt,
      customerName: completed.customerName,
      customerPhone: completed.customerPhone,
      items: completed.items,
      subtotal: completed.subtotal,
      discount: completed.discount,
      tax: completed.tax,
      total: completed.total,
      paymentMethod: completed.paymentMethod,
      paymentStatus: completed.paymentStatus,
      amountReceived: completed.amountReceived,
      change: completed.change,
      design: completed.design,
    }
  }

  function downloadInvoice() {
    const data = getInvoicePdfData()
    if (data) downloadInvoicePdf(data)
  }

  function printInvoice() {
    if (!completed) return
    const invoice = document.querySelector<HTMLElement>('.invoice-layer .invoice-preview')
    if (!invoice) {
      setShareMessage('Could not find the invoice to print. Close the preview and open it again.')
      return
    }

    const frame = document.createElement('iframe')
    frame.title = 'Invoice print document'
    frame.setAttribute('aria-hidden', 'true')
    frame.style.position = 'fixed'
    frame.style.right = '0'
    frame.style.bottom = '0'
    frame.style.width = '0'
    frame.style.height = '0'
    frame.style.border = '0'

    const styleSheets = Array.from(document.head.querySelectorAll('style, link[rel="stylesheet"]'))
      .map((styleSheet) => styleSheet.outerHTML)
      .join('')
    const pageSize = completed.design.printMode === 'thermal'
      ? `${completed.design.thermalWidthMm}mm ${completed.design.thermalLengthMm}mm`
      : 'auto'
    const pageMargin = completed.design.printMode === 'thermal' ? '0' : '10mm'
    frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><base href="${document.baseURI}">${styleSheets}<style>@page{size:${pageSize};margin:${pageMargin}}html,body{margin:0;min-height:0}</style></head><body>${invoice.outerHTML}</body></html>`
    frame.onload = () => {
      const printWindow = frame.contentWindow
      if (!printWindow) {
        frame.remove()
        setShareMessage('Could not open the invoice print dialog. Please try again.')
        return
      }
      const cleanup = () => frame.remove()
      printWindow.addEventListener('afterprint', cleanup, { once: true })
      printWindow.focus()
      printWindow.print()
    }
    document.body.appendChild(frame)
  }

  async function shareInvoiceOnWhatsApp() {
    const data = getInvoicePdfData()
    if (!completed || !data) return
    setShareMessage('')
    const phoneDigits = completed.customerPhone?.replace(/\D/g, '') ?? ''
    const whatsappPhone = phoneDigits.length === 10
      ? `91${phoneDigits}`
      : phoneDigits.length === 11 && phoneDigits.startsWith('0')
        ? `91${phoneDigits.slice(1)}`
        : phoneDigits.length >= 11 && phoneDigits.length <= 15
          ? phoneDigits
          : ''
    if (!whatsappPhone) {
      setShareMessage('Add a valid customer mobile number to open their WhatsApp conversation.')
      return
    }

    const paymentStatus = completed.paymentStatus === 'pending' ? 'Pending confirmation' : 'Payment recorded'
    const message = `Invoice ${completed.invoiceNumber} from ${completed.business.name}\nTotal: ${formatCurrency(completed.total, language)}\nPayment status: ${paymentStatus}`
    const filename = `invoice-${completed.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '-')}.pdf`

    setSharingInvoice(true)
    try {
      const blob = createInvoicePdfBlob(data)
      if (typeof File !== 'undefined' && navigator.share) {
        const file = new File([blob], filename, { type: 'application/pdf' })
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: `Invoice ${completed.invoiceNumber}`, text: message })
          setShareMessage('Choose WhatsApp in the share sheet, then select the customer to send the attached PDF.')
          return
        }
      }

      const whatsappUrl = new URL(`https://wa.me/${whatsappPhone}`)
      whatsappUrl.searchParams.set('text', message)
      window.open(whatsappUrl.toString(), '_blank', 'noopener,noreferrer')

      const downloadUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = downloadUrl
      link.download = filename
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)

      setShareMessage('This browser cannot share PDF files directly. The customer’s WhatsApp conversation is open and the PDF was downloaded; attach it before sending.')
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === 'AbortError') {
        setShareMessage('PDF sharing was cancelled.')
        return
      }
      setShareMessage(shareError instanceof Error ? `Could not share the invoice: ${shareError.message}` : 'Could not share the invoice. Download the PDF and attach it in WhatsApp.')
    } finally {
      setSharingInvoice(false)
    }
  }

  if (completed) {
    if (!invoiceGenerated) {
      return (
        <div className="drawer-layer invoice-layer" role="dialog" aria-modal="true" aria-label={t('Sale completed')}>
          <button className="drawer-backdrop" onClick={onClose} aria-label={t('Close sale summary')} />
          <aside className="checkout-drawer sale-complete-drawer">
            <header className="drawer-header"><div><p className="eyebrow muted">{t('SALE RECORDED')}</p><h2>{t('Sale completed')}</h2></div><button className="icon-button" onClick={onClose} aria-label={t('Close sale summary')}><X size={18} /></button></header>
            <div className="sale-complete-content">
              <span className="sale-complete-icon"><Check size={25} /></span>
              <h3>{t('Sale recorded successfully')}</h3>
              <p>{t('Your sale and payment have been saved. Generate an invoice only if the customer needs one.')}</p>
              <div className="sale-complete-total"><span>{t('Total payable')}</span><strong>{formatCurrency(completed.total, language)}</strong></div>
              <div className="sale-complete-meta"><span>{t('Payment method')}</span><strong>{completed.paymentMethod.replace('_', ' ').toUpperCase()}</strong></div>
              <div className="sale-complete-meta"><span>{t('Payment status')}</span><strong>{completed.paymentStatus === 'pending' ? t('Pending') : t('Paid')}</strong></div>
              <button className="button button-primary sale-generate-invoice" onClick={() => setInvoiceGenerated(true)}><FileText size={16} /> {completed.design.printMode === 'thermal' ? t('Generate thermal receipt') : t('Generate invoice')}</button>
              <button className="button button-secondary sale-done-button" onClick={onClose}>{t('Done')}</button>
            </div>
          </aside>
        </div>
      )
    }
    const design = parseInvoiceDesign(completed.design)
    const invoiceStyle = {
      '--invoice-primary': design.primaryColor,
      '--invoice-accent': design.accentColor,
    } as CSSProperties
    return (
      <div className="drawer-layer invoice-layer" role="dialog" aria-modal="true" aria-label="Invoice preview">
        <button className="drawer-backdrop" onClick={onClose} aria-label="Close invoice" />
        <aside className="checkout-drawer invoice-drawer">
          <header className="drawer-header"><div><p className="eyebrow muted">BILL CREATED</p><h2>{t('Invoice preview')}</h2></div><button className="icon-button" onClick={onClose} aria-label={t('Close invoice')}><X size={18} /></button></header>
          <div className="invoice-preview-wrap">
            <article className={`invoice-preview invoice-layout-${design.layout}${design.printMode === 'thermal' ? ' invoice-thermal' : ''}`} style={{ ...invoiceStyle, '--thermal-width-mm': `${design.thermalWidthMm}mm` } as CSSProperties}>
              <header className="invoice-preview-head"><div className="invoice-shop-mark">{completed.business.logo_url ? <img src={completed.business.logo_url} alt="" /> : completed.business.name.slice(0, 1).toUpperCase()}</div><div className="invoice-shop-details"><strong>{completed.business.name}</strong>{completed.business.address && <span>{completed.business.address}</span>}{completed.business.phone && <span>{completed.business.phone}</span>}{design.showGst && completed.business.gstin && <span>GSTIN: {completed.business.gstin}</span>}</div><div className="invoice-number"><span>{design.title}</span><strong>{completed.invoiceNumber}</strong><small>{new Date(completed.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</small></div></header>
              {design.showCustomer && <section className="invoice-customer"><span>BILLED TO</span><strong>{completed.customerName || 'Walk-in customer'}</strong>{completed.customerPhone && <small>{completed.customerPhone}</small>}</section>}
              <div className="invoice-table-scroll"><table className="invoice-items-table"><thead>{design.printMode === 'thermal' ? <tr><th>Item</th><th>Qty</th><th>Amount</th></tr> : <tr><th>Item</th><th>Qty</th><th>Rate</th><th>Tax</th><th>Amount</th></tr>}</thead><tbody>{completed.items.map((item, index) => <tr key={`${item.product_name}-${index}`}><td><strong>{item.product_name}</strong>{item.variant_name && <small>{item.variant_name}</small>}{design.printMode === 'thermal' && <small>{formatCurrency(item.unit_price, language)} each · Tax {item.tax_rate}%</small>}{item.sku && design.printMode !== 'thermal' && <small>SKU {item.sku}</small>}{item.discount_amount > 0 && <small>Discount {formatCurrency(item.discount_amount, language)}</small>}</td><td>{item.quantity}</td>{design.printMode !== 'thermal' && <><td>{formatCurrency(item.unit_price, language)}</td><td>{item.tax_rate}%</td></>}<td>{formatCurrency(item.line_total, language)}</td></tr>)}</tbody></table></div>
              <section className="invoice-totals"><div><span>Subtotal</span><strong>{formatCurrency(completed.subtotal, language)}</strong></div>{completed.discount > 0 && <div className="invoice-discount"><span>Discount</span><strong>− {formatCurrency(completed.discount, language)}</strong></div>}<div><span>Tax</span><strong>{formatCurrency(completed.tax, language)}</strong></div><div className="invoice-grand-total"><span>Total payable</span><strong>{formatCurrency(completed.total, language)}</strong></div></section>
              <section className="invoice-payment"><span>PAYMENT</span><strong>{completed.paymentMethod.replace('_', ' ').toUpperCase()}</strong><small className={completed.paymentStatus === 'pending' ? 'payment-pending' : 'payment-paid'}>{completed.paymentStatus === 'pending' ? 'Awaiting provider confirmation' : 'Payment recorded'}</small>{completed.paymentMethod === 'cash' && <><div><span>Cash received</span><b>{formatCurrency(completed.amountReceived, language)}</b></div>{completed.change > 0 && <div><span>Change returned</span><b>{formatCurrency(completed.change, language)}</b></div>}</>}</section>
              <footer className="invoice-preview-footer">{design.thankYou}{design.terms && <small>{design.terms}</small>}</footer>
            </article>
          </div>
          <div className="invoice-share-info">
            <p>Share the invoice PDF from the device share sheet, choose WhatsApp, then select the customer. If file sharing is unavailable, the customer’s chat opens and the PDF downloads for manual attachment.</p>
            {shareMessage && <p role="status">{shareMessage}</p>}
          </div>
          <footer className="checkout-footer invoice-actions"><button className="button button-secondary" onClick={printInvoice}><Printer size={15} /> {design.printMode === 'thermal' ? t('Print receipt') : t('Print')}</button><button className="button button-whatsapp" onClick={() => void shareInvoiceOnWhatsApp()} disabled={sharingInvoice}><MessageCircle size={15} /> {sharingInvoice ? t('Sharing…') : t('WhatsApp')}</button><button className="button button-primary" onClick={downloadInvoice}>{t('Download PDF')} <ArrowRight size={15} /></button></footer>
        </aside>
      </div>
    )
  }

  return (
    <div className="drawer-layer" role="dialog" aria-modal="true" aria-label="Checkout">
      <button className="drawer-backdrop" onClick={onClose} aria-label="Close checkout" />
      <aside className="checkout-drawer">
        <header className="drawer-header"><div><p className="eyebrow muted">{t('CHECKOUT')}</p><h2>{t('Complete the payment')}</h2></div><button className="icon-button" onClick={onClose} aria-label={t('Close checkout')}><X size={18} /></button></header>
        <form id="checkout-submit" className="checkout-form" onSubmit={submit}>
          {error && <div className="form-message form-error checkout-error">{error}</div>}
          <section className="checkout-section"><h3>{t('Customer details')}</h3><div className="walk-in-row"><button type="button" className="walk-in-button active"><Check size={13} /> {t('Walk-in customer')}</button><span>{t('Customer details are optional')}</span></div><div className="checkout-fields">
            <label>{t('Mobile number')}<div className="customer-phone-field"><input inputMode="tel" autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={customerSuggestions.length > 0} aria-controls="saved-customer-suggestions" value={customerPhone} onChange={(event) => { const nextPhone = event.target.value; setCustomerPhone(nextPhone); if (selectedCustomerPhone && nextPhone !== selectedCustomerPhone) { setSelectedCustomerPhone(''); setCustomerName('') } }} placeholder="+91 98765 43210" />
              {customerSuggestions.length > 0 && <div className="customer-suggestions" id="saved-customer-suggestions" role="listbox" aria-label={t('Saved customers')}>{customerSuggestions.map((customer) => <button key={customer.id} type="button" role="option" aria-selected="false" onClick={() => { setCustomerPhone(customer.phone); setCustomerName(customer.name ?? ''); setSelectedCustomerPhone(customer.phone); setCustomerSuggestions([]) }}><strong>{customer.phone}</strong>{customer.name && <small>{customer.name}</small>}</button>)}</div>}
            </div>{customerLookupError && <small className="customer-lookup-error" role="status">{t('Could not search saved customers')}: {customerLookupError}</small>}</label>
            <label>{t('Customer name')}<input value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder={t('Optional')} /></label>
          </div></section>
          <section className="checkout-section"><h3>{t('Payment method')}</h3><div className="payment-options"><PaymentOption active={paymentMethod === 'cash'} icon={<Banknote size={19} />} title={t('Cash')} subtitle={t('Pay at counter')} onClick={() => setPaymentMethod('cash')} /><PaymentOption active={paymentMethod === 'upi'} icon={<Smartphone size={19} />} title={t('UPI')} subtitle={t('QR or app')} onClick={() => setPaymentMethod('upi')} /><PaymentOption active={paymentMethod === 'card'} icon={<WalletCards size={19} />} title={t('Card')} subtitle={t('Debit or credit')} onClick={() => setPaymentMethod('card')} /><PaymentOption active={paymentMethod === 'bank'} icon={<Banknote size={19} />} title={t('Bank')} subtitle={t('Transfer')} onClick={() => setPaymentMethod('bank')} /></div></section>
          {paymentMethod === 'cash' && <section className="cash-section"><div><span>{t('Amount payable')}</span><strong>{formatCurrency(total, language)}</strong></div><label>{t('Cash received')}<input type="number" min={total} step="0.01" value={cashReceived} onChange={(event) => setCashReceived(event.target.value)} placeholder={total.toFixed(2)} /></label><div className={balance >= 0 ? 'change-box positive' : 'change-box'}><span>{t('Balance to return')}</span><strong>{formatCurrency(Math.max(0, balance), language)}</strong></div></section>}
          {paymentMethod === 'upi' && <div className="upi-confirmation">
            <div className="upi-qr-panel">
              {upiId
                ? <QRCodeSVG className="upi-qr" value={`upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(businessName)}&am=${total.toFixed(2)}&cu=INR`} size={240} level="M" marginSize={3} />
                : <span className="upi-empty"><Smartphone size={40} /></span>}
              <span className="upi-amount-label">{t('Amount payable')}</span>
              <strong className="upi-amount">{formatCurrency(total, language)}</strong>
            </div>
            <div className="upi-payment-details">
              <div><strong>{t('UPI verification required')}</strong><p>{upiId ? `Pay to ${upiId}` : t('Add a configured UPI ID in Settings before requesting customer payment.')}</p></div>
              <label>{t('Payment reference')}<input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} placeholder="UPI transaction / UTR" /></label>
            </div>
          </div>}
          {paymentMethod !== 'cash' && paymentMethod !== 'upi' && <div className="payment-notice"><WalletCards size={18} /><span><strong>{t('Manual confirmation')}</strong> {t('Record this payment only after the provider or bank confirms it.')}</span></div>}
        </form>
        <footer className="checkout-footer"><button type="button" className="button button-secondary" onClick={onClose}><ArrowLeft size={16} /> {t('Back to cart')}</button><button type="submit" form="checkout-submit" className="button button-primary" disabled={busy || (paymentMethod === 'cash' && (cash < total))}>{busy ? t('Processing…') : t('Confirm payment')} <Check size={16} /></button></footer>
      </aside>
    </div>
  )
}

function PaymentOption({ active, icon, title, subtitle, onClick }: { active: boolean; icon: ReactNode; title: string; subtitle: string; onClick: () => void }) {
  return <button type="button" className={active ? 'payment-option active' : 'payment-option'} onClick={onClick}><span className="payment-icon">{icon}</span><span><strong>{title}</strong><small>{subtitle}</small></span>{active && <Check size={14} />}</button>
}

function formatCurrency(value: number, language: 'en' | 'hi' | 'ta' = 'en') {
  return new Intl.NumberFormat(localeForLanguage(language), { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value)
}
