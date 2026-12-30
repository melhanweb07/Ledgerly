import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Clock3, Minus, Plus, ShieldCheck, Store } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { localeForLanguage, useLanguage, type AppLanguage } from '../i18n/LanguageContext'
import ProductImageAttribution from './ProductImageAttribution'

type ShopVariant = { id: string; name: string; unit: string; price: number }
type ShopProduct = {
  id: string
  name: string
  image_url: string | null
  category: string | null
  tax_rate: number
  variants: ShopVariant[]
}
type ShopInfo = {
  id: string
  name: string
  business_type: string
  description: string | null
  image_url: string | null
  delivery_enabled: boolean
  delivery_charge: number
  opening_time: string | null
  closing_time: string | null
}
type OrderCatalog = { shop: ShopInfo; products: ShopProduct[] }
type OrderCartItem = ShopVariant & { productId: string; productName: string; taxRate: number; quantity: number }

const money = (value: number, language: AppLanguage) =>
  new Intl.NumberFormat(localeForLanguage(language), { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value)

const localTimeValue = (date: Date) =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`

const pickupDateTime = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  const date = new Date()
  date.setHours(hours, minutes, 0, 0)
  return date
}

const displayShopTime = (time: string, locale: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  const date = new Date()
  date.setHours(hours, minutes, 0, 0)
  return date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
}

export default function PublicShopPage() {
  const { businessId = '' } = useParams()
  const { language, setLanguage, t } = useLanguage()
  const [catalog, setCatalog] = useState<OrderCatalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [cart, setCart] = useState<Record<string, OrderCartItem>>({})
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [pickupTime, setPickupTime] = useState('')
  const [fulfillmentMethod, setFulfillmentMethod] = useState<'pickup' | 'delivery'>('pickup')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const [orderError, setOrderError] = useState('')
  const [confirmation, setConfirmation] = useState<{
    orderNumber: string
    total: number
    fulfillmentMethod: 'pickup' | 'delivery'
    pickupAt: string | null
    deliveryAddress: string | null
  } | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      setCatalog(null)
      setFulfillmentMethod('pickup')
      if (!supabase) {
        setError(t('Shop ordering is not available right now.'))
        setLoading(false)
        return
      }
      const { data, error: resultError } = await supabase.rpc('get_public_shop_catalog', {
        target_business_id: businessId,
      })
      if (!active) return
      if (resultError) setError(resultError.message)
      else if (!data) setError(t('This shop is unavailable or has ordering turned off.'))
      else {
        const result = data as OrderCatalog
        setCatalog(result)
        const description = result.shop.description || `${result.shop.name} · ${result.shop.business_type}`
        const image = result.shop.image_url || `${window.location.origin}/pwa-icon.svg`
        document.title = `${result.shop.name} · ${t('Order online')}`
        updateMeta('meta[name="description"]', 'name', 'description', description)
        updateMeta('meta[property="og:title"]', 'property', 'og:title', result.shop.name)
        updateMeta('meta[property="og:description"]', 'property', 'og:description', description)
        updateMeta('meta[property="og:image"]', 'property', 'og:image', image)
        updateMeta('meta[property="og:url"]', 'property', 'og:url', window.location.href)
        updateMeta('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image')
      }
      setLoading(false)
    }

    void load()
    return () => { active = false }
  }, [businessId, t])

  const items = Object.values(cart)
  const subtotal = useMemo(() => items.reduce((sum, item) => sum + item.price * item.quantity, 0), [items])
  const tax = useMemo(() => items.reduce((sum, item) => sum + item.price * item.quantity * item.taxRate / 100, 0), [items])
  const deliveryFee = fulfillmentMethod === 'delivery' ? Number(catalog?.shop.delivery_charge ?? 0) : 0
  const total = subtotal + tax + deliveryFee
  const now = new Date()
  const firstFutureMinute = new Date(now)
  firstFutureMinute.setSeconds(0, 0)
  if (now.getSeconds() > 0 || now.getMilliseconds() > 0) firstFutureMinute.setMinutes(firstFutureMinute.getMinutes() + 1)
  const currentTime = localTimeValue(firstFutureMinute)
  const openingTime = catalog?.shop.opening_time?.slice(0, 5) ?? ''
  const closingTime = catalog?.shop.closing_time?.slice(0, 5) ?? ''
  const pickupTimeMin = openingTime && openingTime > currentTime ? openingTime : currentTime
  const hasPickupTimeAvailable = firstFutureMinute.toDateString() === now.toDateString()
    && (!closingTime || pickupTimeMin <= closingTime)

  function addToCart(product: ShopProduct, variant: ShopVariant) {
    setCart((current) => {
      const existing = current[variant.id]
      return {
        ...current,
        [variant.id]: {
          ...variant,
          productId: product.id,
          productName: product.name,
          taxRate: Number(product.tax_rate),
          quantity: (existing?.quantity ?? 0) + 1,
        },
      }
    })
  }

  function changeQuantity(variantId: string, amount: number) {
    setCart((current) => {
      const selected = current[variantId]
      if (!selected) return current
      if (selected.quantity + amount <= 0) {
        const next = { ...current }
        delete next[variantId]
        return next
      }
      return { ...current, [variantId]: { ...selected, quantity: selected.quantity + amount } }
    })
  }

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !catalog || items.length === 0) return
    if (fulfillmentMethod === 'delivery' && !deliveryAddress.trim()) {
      setOrderError(t('Enter a delivery address.'))
      return
    }
    const pickupDate = fulfillmentMethod === 'pickup' && pickupTime ? pickupDateTime(pickupTime) : null
    if (fulfillmentMethod === 'pickup' && (!hasPickupTimeAvailable || !pickupDate || Number.isNaN(pickupDate.getTime()) || pickupDate <= new Date())) {
      setOrderError(t('Choose an available pickup time today.'))
      return
    }
    setSubmitting(true)
    setOrderError('')
    try {
      const { data, error: resultError } = await supabase.rpc('submit_public_shop_order', {
        target_business_id: businessId,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        cart_items: items.map((item) => ({ variant_id: item.id, quantity: item.quantity })),
        order_request_id: requestId,
        requested_pickup_at: pickupDate?.toISOString() ?? null,
        requested_fulfillment_method: fulfillmentMethod,
        requested_delivery_address: fulfillmentMethod === 'delivery' ? deliveryAddress.trim() : null,
      })
      if (resultError) {
        setOrderError(resultError.message)
        return
      }
      const result = data as {
        order_number: string
        grand_total: number
        fulfillment_method?: 'pickup' | 'delivery'
        pickup_at?: string | null
        delivery_address?: string | null
      }
      const savedMethod = result.fulfillment_method ?? fulfillmentMethod
      setConfirmation({
        orderNumber: result.order_number,
        total: Number(result.grand_total),
        fulfillmentMethod: savedMethod,
        pickupAt: result.pickup_at ?? (savedMethod === 'pickup' ? pickupDate?.toISOString() ?? null : null),
        deliveryAddress: result.delivery_address ?? (savedMethod === 'delivery' ? deliveryAddress.trim() : null),
      })
      setCart({})
      setPickupTime('')
      setRequestId(crypto.randomUUID())
    } catch (submitError) {
      setOrderError(submitError instanceof Error ? submitError.message : t('Unable to place this order. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <main className="public-shop-state">{t('Loading shop…')}</main>
  if (!catalog) return <main className="public-shop-state"><ShieldCheck size={26} /><h1>{t('Shop unavailable')}</h1><p>{error}</p><Link to="/login">{t('Go to NammaDukaan')}</Link></main>

  const shop = catalog.shop
  return (
    <main className="public-shop-page">
      <header>
        <Link to="/login"><span className="brand-mark"><Store size={18} /></span> NammaDukaan</Link>
        <label className="public-language"><span>{t('Language')}</span><select value={language} onChange={(event) => setLanguage(event.target.value as AppLanguage)} aria-label={t('Interface language')}><option value="en">EN</option><option value="hi">हि</option><option value="ta">த</option></select></label>
      </header>
      <section className="public-shop-hero">
        <ShopLogo key={shop.image_url ?? shop.name} imageUrl={shop.image_url} name={shop.name} />
        <div className="public-shop-info"><p className="eyebrow muted">{shop.business_type.replaceAll('_', ' ')}</p><h1>{shop.name}</h1><p>{shop.description || t('Welcome to our shop.')}</p>{shop.opening_time && shop.closing_time && <span className="public-shop-hours"><Clock3 size={14} /><span><strong>{t('Shop hours')}</strong>{displayShopTime(shop.opening_time, localeForLanguage(language))} – {displayShopTime(shop.closing_time, localeForLanguage(language))}</span></span>}<span className="public-order-badge"><Check size={14} /> {t('Order from the store')}</span></div>
      </section>

      {confirmation ? (
        <section className="public-order-confirmation">
          <span className="public-confirmation-icon"><Check size={25} /></span>
          <p className="eyebrow muted">{t('ORDER PLACED')}</p>
          <h2>{t('Your order is with the shop')}</h2>
          <p>{t('Show this order number to the shop owner. They will prepare your order and provide your invoice.')}</p>
          <strong className="public-order-number">{confirmation.orderNumber}</strong>
          <span>{t('Order total')}: {money(confirmation.total, language)}</span>
          {confirmation.fulfillmentMethod === 'delivery'
            ? <span><strong>{t('Delivery address')}:</strong> {confirmation.deliveryAddress}</span>
            : confirmation.pickupAt && <span><strong>{t('Requested pickup')}:</strong> {new Date(confirmation.pickupAt).toLocaleTimeString(localeForLanguage(language), { hour: 'numeric', minute: '2-digit' })}</span>}
          <button type="button" className="button button-primary public-back-to-shop" onClick={() => setConfirmation(null)}><ArrowLeft size={15} /> {t('Back to shop')}</button>
        </section>
      ) : (
        <>
          <div className="public-products-heading"><div><p className="eyebrow muted">{t('SHOP CATALOG')}</p><h2>{t('Available products')}</h2></div><span>{catalog.products.length} {t('products')}</span></div>
          {catalog.products.length === 0 ? <div className="public-empty">{t('No products are available right now.')}</div> : (
            <section className="public-product-grid">
              {catalog.products.map((product) => (
                <article className="public-product-card" key={product.id}>
                  {product.image_url && <div className="public-product-image"><img src={product.image_url} alt="" loading="lazy" /><div className="public-product-image-copy"><span className="public-product-category">{product.category || t('Uncategorized')}</span><h3>{product.name}</h3></div></div>}
                  <div className="public-product-copy">
                    {product.image_url && <ProductImageAttribution imageUrl={product.image_url} />}
                    {!product.image_url && <><span className="public-product-category">{product.category || t('Uncategorized')}</span><h3>{product.name}</h3></>}
                    {product.variants.map((variant) => {
                      const selected = cart[variant.id]
                      return <div className="public-variant-row" key={variant.id}>
                        <span><strong>{variant.name}</strong><small>{money(Number(variant.price), language)} / {variant.unit}</small></span>
                        {selected ? <div className="public-quantity"><button type="button" onClick={() => changeQuantity(variant.id, -1)} aria-label={t('Decrease quantity')}><Minus size={13} /></button><b>{selected.quantity}</b><button type="button" onClick={() => changeQuantity(variant.id, 1)} aria-label={t('Increase quantity')}><Plus size={13} /></button></div> : <button className="button button-secondary public-add-button" type="button" onClick={() => addToCart(product, variant)}><Plus size={14} /> {t('Add')}</button>}
                      </div>
                    })}
                  </div>
                </article>
              ))}
            </section>
          )}
          {items.length > 0 && (
            <section className="public-order-panel">
              <div className="public-order-summary">
                <div className="public-products-heading"><div><p className="eyebrow muted">{t('YOUR ORDER')}</p><h2>{t('Order summary')}</h2></div><span>{items.reduce((sum, item) => sum + item.quantity, 0)} {t('items')}</span></div>
                <div className="public-order-lines">{items.map((item) => <div key={item.id}><span>{item.productName} · {item.name} × {item.quantity}</span><strong>{money(item.price * item.quantity, language)}</strong></div>)}</div>
                <div className="public-order-total"><span>{t('Subtotal')}</span><strong>{money(subtotal, language)}</strong></div>
                <div className="public-order-total"><span>{t('Tax')}</span><strong>{money(tax, language)}</strong></div>
                {fulfillmentMethod === 'delivery' && <div className="public-order-total"><span>{t('Delivery charge')}</span><strong>{money(deliveryFee, language)}</strong></div>}
                <div className="public-order-total grand"><span>{t('Total payable')}</span><strong>{money(total, language)}</strong></div>
              </div>
              <form className="public-order-form" onSubmit={submitOrder}>
                <h3>{t('Your details')}</h3>
                <label>{t('Customer name')}<input value={customerName} onChange={(event) => setCustomerName(event.target.value)} maxLength={120} autoComplete="name" required /></label>
                <label>{t('Mobile number')}<input value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} type="tel" inputMode="tel" maxLength={30} autoComplete="tel" required /></label>
                <fieldset className="public-fulfillment-options"><legend>{t('How would you like to receive your order?')}</legend>
                  {catalog.shop.delivery_enabled ? <>
                    <label><input type="radio" name="fulfillment-method" checked={fulfillmentMethod === 'pickup'} onChange={() => setFulfillmentMethod('pickup')} /> <span>{t('Manual pickup')}</span></label>
                    <label><input type="radio" name="fulfillment-method" checked={fulfillmentMethod === 'delivery'} onChange={() => setFulfillmentMethod('delivery')} /> <span>{t('Delivery')} · {money(Number(catalog.shop.delivery_charge), language)}</span></label>
                  </> : <p>{t('Manual pickup')}</p>}
                </fieldset>
                {fulfillmentMethod === 'delivery'
                  ? <label>{t('Delivery address')}<textarea value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} maxLength={500} autoComplete="street-address" required /></label>
                  : hasPickupTimeAvailable
                    ? <label>{t('Pickup time today')}<input type="time" value={pickupTime} onChange={(event) => setPickupTime(event.target.value)} min={pickupTimeMin} max={closingTime || undefined} required /></label>
                    : <p className="public-no-pickup-times">{t('No pickup times are available today.')}</p>}
                <p>{t('Place your order while at the store. The shop will confirm it and prepare your invoice.')}</p>
                {orderError && <div className="form-message form-error" role="alert">{orderError}</div>}
                <button className="button button-primary" disabled={submitting || (fulfillmentMethod === 'pickup' && !hasPickupTimeAvailable)}>{submitting ? t('Placing order…') : t('Place order')} <ArrowRight size={16} /></button>
              </form>
            </section>
          )}
        </>
      )}
      <footer className="public-shop-footer"><ArrowLeft size={13} /> {t('Order directly from the shop')}</footer>
    </main>
  )
}

function ShopLogo({ imageUrl, name }: { imageUrl: string | null; name: string }) {
  const [failed, setFailed] = useState(false)
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
  return <div className="public-shop-logo">
    {imageUrl && !failed
      ? <img src={imageUrl} alt={`${name} logo`} onError={() => setFailed(true)} />
      : <span aria-label={`${name} logo`}>{initials || <Store size={29} />}</span>}
  </div>
}

function updateMeta(selector: string, attribute: 'name' | 'property', key: string, value: string) {
  let element = document.querySelector<HTMLMetaElement>(selector)
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attribute, key)
    document.head.appendChild(element)
  }
  element.content = value
}
