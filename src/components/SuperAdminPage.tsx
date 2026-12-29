import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Building2, CreditCard, FileText, Package, Search, ShieldCheck, ShoppingBag, Store } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
const SuperAdminCharts = lazy(() => import('./SuperAdminCharts'))

type Shop = {
  business_id: string
  shop_name: string
  business_type: string
  status: string
  joined_at: string
  subscription_expires_at: string | null
  owner_name: string | null
  owner_email: string | null
  district: string | null
  phone: string | null
  address: string | null
  product_count: number | string
  invoice_count: number | string
  order_count: number | string
}

const countFormat = new Intl.NumberFormat('en-IN')
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' })
const subscriptionDateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

function subscriptionState(expiresAt: string | null) {
  if (!expiresAt) return { label: 'Inactive · not subscribed', className: 'unsubscribed' }
  if (new Date(expiresAt).getTime() <= Date.now()) return { label: 'Inactive · expired', className: 'expired' }
  return { label: 'Active', className: 'active' }
}

export default function SuperAdminPage() {
  const [shops, setShops] = useState<Shop[]>([])
  const [search, setSearch] = useState('')
  const [districtFilter, setDistrictFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [authorized, setAuthorized] = useState<boolean | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase) {
        setError('Supabase is not configured.')
        setLoading(false)
        return
      }

      const access = await supabase.rpc('is_platform_admin')
      if (!active) return
      if (access.error) {
        setError(access.error.message)
        setLoading(false)
        return
      }
      setAuthorized(Boolean(access.data))
      if (!access.data) {
        setLoading(false)
        return
      }

      const result = await supabase.rpc('get_platform_shop_overview')
      if (!active) return
      if (result.error) setError(result.error.message)
      else setShops((result.data ?? []) as Shop[])
      setLoading(false)
    }

    void load()
    return () => { active = false }
  }, [])

  const visibleShops = useMemo(() => {
    const term = search.trim().toLowerCase()
    return shops.filter((shop) =>
      (!districtFilter || shop.district === districtFilter) &&
      (!term || [shop.shop_name, shop.business_type, shop.owner_name, shop.owner_email, shop.district, shop.phone, shop.address, subscriptionState(shop.subscription_expires_at).label]
        .some((value) => value?.toLowerCase().includes(term))))
  }, [shops, search, districtFilter])

  const productCount = shops.reduce((sum, shop) => sum + Number(shop.product_count), 0)
  const invoiceCount = shops.reduce((sum, shop) => sum + Number(shop.invoice_count), 0)
  const orderCount = shops.reduce((sum, shop) => sum + Number(shop.order_count), 0)
  const activeSubscriptionCount = shops.filter((shop) =>
    shop.subscription_expires_at && new Date(shop.subscription_expires_at).getTime() > Date.now(),
  ).length

  if (loading) return <main className="center-screen"><div className="loading-screen"><span className="brand-mark"><Store size={20} /></span><span className="loading-line" /></div></main>
  if (authorized !== true) {
    return <main className="center-screen"><section className="error-card platform-access-card"><ShieldCheck size={28} /><h1>{error ? 'Platform admin unavailable' : 'Access restricted'}</h1><p>{error || 'Your account is not authorized to view platform business data.'}</p><Link className="button button-primary" to="/app">Return to workspace</Link></section></main>
  }

  return (
    <div className="module-page platform-admin-page">
      <div className="module-header"><div><p className="eyebrow muted">PLATFORM MANAGEMENT</p><h1>Super Admin</h1><p>Overview of registered shops and their account activity.</p></div><Link className="button button-secondary" to="/app">Business workspace</Link></div>
      {error && <div className="form-message form-error" role="alert">{error}</div>}
      <section className="platform-summary" aria-label="Platform summary">
        <article><span><Building2 size={17} /> Registered shops</span><strong>{countFormat.format(shops.length)}</strong></article>
        <article><span><Package size={17} /> Products</span><strong>{countFormat.format(productCount)}</strong></article>
        <article><span><FileText size={17} /> Invoices created</span><strong>{countFormat.format(invoiceCount)}</strong></article>
        <article><span><ShoppingBag size={17} /> Orders received</span><strong>{countFormat.format(orderCount)}</strong></article>
        <article><span><CreditCard size={17} /> Active subscriptions</span><strong>{countFormat.format(activeSubscriptionCount)}</strong></article>
      </section>
      <Suspense fallback={<div className="platform-insight-empty">Loading platform insights…</div>}><SuperAdminCharts shops={shops} onDistrictSelect={setDistrictFilter} /></Suspense>
      <div className="module-toolbar platform-admin-filters">
        <div className="module-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search shop, owner, district, state, or status" /></div>
        <label className="platform-district-filter">District / state<select value={districtFilter} onChange={(event) => setDistrictFilter(event.target.value)}><option value="">All districts / states</option>{Array.from(new Set(shops.map((shop) => shop.district).filter((district): district is string => Boolean(district)))).sort().map((district) => <option value={district} key={district}>{district}</option>)}</select></label>
      </div>
      <div className="data-card platform-shops-table"><table><thead><tr><th>Shop</th><th>Shop owner</th><th>District / state</th><th>Products</th><th>Invoices created</th><th>Orders received</th><th>Date joined</th><th>Subscription</th><th>Status</th></tr></thead><tbody>
        {visibleShops.length === 0
          ? <tr><td colSpan={9}><div className="table-empty"><Building2 size={24} /><strong>{shops.length ? 'No shops match your filters' : 'No shops registered yet'}</strong></div></td></tr>
          : visibleShops.map((shop) => {
            const subscription = subscriptionState(shop.subscription_expires_at)
            return <tr key={shop.business_id}>
              <td><strong>{shop.shop_name}</strong><small className="table-subtext">{shop.business_type.replaceAll('_', ' ')}</small>{shop.address && <small className="table-subtext">{shop.address}</small>}</td>
              <td><strong>{shop.owner_name || '—'}</strong><small className="table-subtext">{shop.owner_email || 'No email'}</small><small className="table-subtext">{shop.phone || 'No shop phone'}</small></td>
              <td>{shop.district || '—'}</td>
              <td>{countFormat.format(Number(shop.product_count))}</td>
              <td>{countFormat.format(Number(shop.invoice_count))}</td>
              <td>{countFormat.format(Number(shop.order_count))}</td>
              <td>{dateFormat.format(new Date(shop.joined_at))}</td>
              <td><span className={`platform-status ${subscription.className}`}>{subscription.label}</span>{shop.subscription_expires_at && <small className="table-subtext">Until {subscriptionDateFormat.format(new Date(shop.subscription_expires_at))}</small>}</td>
              <td><span className={`platform-status ${shop.status}`}>{shop.status}</span></td>
            </tr>
          })}
      </tbody></table></div>
    </div>
  )
}
