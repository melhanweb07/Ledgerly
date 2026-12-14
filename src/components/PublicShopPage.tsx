import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ShieldCheck, Store } from 'lucide-react'
import { supabase } from '../lib/supabase'

type PublicShop = {
  name: string
  business_type: string
  share_description: string | null
  share_image_url: string | null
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

export default function PublicShopPage() {
  const { businessId = '' } = useParams()
  const [shop, setShop] = useState<PublicShop | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase) {
        setError('Shop sharing is not configured.')
        setLoading(false)
        return
      }
      const { data, error: resultError } = await supabase
        .from('businesses')
        .select('name,business_type,share_description,share_image_url')
        .eq('id', businessId)
        .eq('share_enabled', true)
        .eq('status', 'active')
        .maybeSingle()
      if (!active) return
      if (resultError) setError(resultError.message)
      else if (!data) setError('This shop is unavailable or has sharing turned off.')
      else {
        const publicShop = data as PublicShop
        setShop(publicShop)
        const description = publicShop.share_description || `${publicShop.name} · ${publicShop.business_type}`
        const image = publicShop.share_image_url || `${window.location.origin}/pwa-icon.svg`
        document.title = `${publicShop.name} · Ledgerly`
        updateMeta('meta[name="description"]', 'name', 'description', description)
        updateMeta('meta[property="og:title"]', 'property', 'og:title', publicShop.name)
        updateMeta('meta[property="og:description"]', 'property', 'og:description', description)
        updateMeta('meta[property="og:image"]', 'property', 'og:image', image)
        updateMeta('meta[property="og:url"]', 'property', 'og:url', window.location.href)
        updateMeta('meta[name="twitter:card"]', 'name', 'twitter:card', 'summary_large_image')
        updateMeta('meta[name="twitter:title"]', 'name', 'twitter:title', publicShop.name)
        updateMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description)
        updateMeta('meta[name="twitter:image"]', 'name', 'twitter:image', image)
      }
      setLoading(false)
    }

    void load()
    return () => { active = false }
  }, [businessId])

  if (loading) return <main className="public-shop-state">Loading shop preview…</main>
  if (!shop) return <main className="public-shop-state"><ShieldCheck size={26} /><h1>Shop preview unavailable</h1><p>{error}</p><Link to="/login">Go to Ledgerly</Link></main>

  const image = shop.share_image_url || `${window.location.origin}/pwa-icon.svg`
  return (
    <main className="public-shop-page">
      <header><Link to="/login"><span className="brand-mark"><Store size={18} /></span> Ledgerly</Link><span>Shop profile</span></header>
      <article className="public-shop-card">
        <img src={image} alt={`${shop.name} preview`} />
        <div><p className="eyebrow muted">{shop.business_type.replaceAll('_', ' ')}</p><h1>{shop.name}</h1><p>{shop.share_description || 'Welcome to our shop.'}</p></div>
      </article>
    </main>
  )
}
