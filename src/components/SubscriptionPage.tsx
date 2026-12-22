import { useCallback, useEffect, useState } from 'react'
import { Clock3, CreditCard, RefreshCw, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../i18n/LanguageContext'
import { supabase } from '../lib/supabase'

type Props = { businessId: string; businessName: string; role: 'owner' | 'admin' | 'cashier' }
type RazorpayPaymentResponse = {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}
type RazorpayOptions = {
  key: string
  amount: number
  currency: string
  name: string
  description: string
  order_id: string
  prefill?: { name?: string; email?: string }
  notes?: Record<string, string>
  theme?: { color: string }
  handler: (response: RazorpayPaymentResponse) => void | Promise<void>
  modal?: { ondismiss?: () => void }
}
type RazorpayCheckout = {
  open: () => void
  on: (event: 'payment.failed', handler: (response: { error?: { description?: string } }) => void) => void
}
type CreateOrderResponse = {
  key_id: string
  order_id: string
  amount: number
  currency: string
  business_name: string
  prefill: { name?: string; email?: string }
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayCheckout
  }
}

let razorpayScriptPromise: Promise<void> | null = null

function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve()
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://checkout.razorpay.com/v1/checkout.js'
      script.async = true
      script.onload = () => window.Razorpay ? resolve() : reject(new Error('Razorpay checkout did not load.'))
      script.onerror = () => {
        razorpayScriptPromise = null
        reject(new Error('Unable to load Razorpay checkout. Check your internet connection and try again.'))
      }
      document.body.appendChild(script)
    })
  }
  return razorpayScriptPromise
}

export default function SubscriptionPage({ businessId, businessName, role }: Props) {
  const { language, t } = useLanguage()
  const [expiresAt, setExpiresAt] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [now, setNow] = useState(Date.now())

  const refresh = useCallback(async () => {
    if (!supabase) {
      setLoading(false)
      setError(t('Supabase is not configured.'))
      return
    }
    setLoading(true)
    const { data, error: resultError } = await supabase
      .from('businesses')
      .select('subscription_expires_at')
      .eq('id', businessId)
      .maybeSingle()
    if (resultError) setError(resultError.message)
    else {
      setError('')
      setExpiresAt(data?.subscription_expires_at ?? null)
    }
    setLoading(false)
  }, [businessId, t])

  useEffect(() => { void refresh() }, [refresh])

  useEffect(() => {
    if (!expiresAt) return
    const expiry = new Date(expiresAt).getTime()
    if (expiry <= Date.now()) return
    const timer = window.setInterval(() => {
      const currentTime = Date.now()
      setNow(currentTime)
      if (currentTime >= expiry) window.clearInterval(timer)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [expiresAt])

  const expiryTime = expiresAt ? new Date(expiresAt).getTime() : 0
  const remainingSeconds = Math.max(0, Math.ceil((expiryTime - now) / 1000))
  const active = remainingSeconds > 0
  const countdownDays = Math.floor(remainingSeconds / 86400)
  const countdownHours = Math.floor((remainingSeconds % 86400) / 3600)
  const countdownMinutes = Math.floor((remainingSeconds % 3600) / 60)
  const countdownRemainingSeconds = remainingSeconds % 60
  const dateLocale = language === 'ta' ? 'ta-IN' : language === 'hi' ? 'hi-IN' : 'en-IN'

  async function responseJson<T>(response: Response): Promise<T> {
    const result = await response.json() as T & { error?: string }
    if (!response.ok) throw new Error(result.error || t('Subscription payment could not be completed.'))
    return result
  }

  async function startPayment() {
    if (!supabase || role !== 'owner' || busy) return
    setBusy(true)
    setError('')
    setMessage('')

    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) throw sessionError
      const accessToken = sessionData.session?.access_token
      if (!accessToken) throw new Error(t('Sign in again to continue.'))

      const order = await responseJson<CreateOrderResponse>(await fetch('/api/subscription/create-order', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ business_id: businessId }),
      }))
      await loadRazorpayCheckout()
      if (!window.Razorpay) throw new Error(t('Razorpay checkout did not load.'))

      const checkout = new window.Razorpay({
        key: order.key_id,
        amount: order.amount,
        currency: order.currency,
        name: 'NammaDukaan',
        description: t('30 days of billing access'),
        order_id: order.order_id,
        prefill: order.prefill,
        notes: { business_name: order.business_name },
        theme: { color: '#176745' },
        handler: async (paymentResponse) => {
          try {
            const result = await responseJson<{ expires_at: string }>(await fetch('/api/subscription/verify-payment', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                business_id: businessId,
                ...paymentResponse,
              }),
            }))
            setExpiresAt(result.expires_at)
            setMessage(t('Payment verified. Billing is now active for 30 days.'))
          } catch (verificationError) {
            setError(verificationError instanceof Error ? verificationError.message : t('Payment verification failed.'))
          } finally {
            setBusy(false)
          }
        },
        modal: { ondismiss: () => setBusy(false) },
      })
      checkout.on('payment.failed', (paymentFailure) => {
        setError(paymentFailure.error?.description || t('Payment was not completed. You can try again.'))
        setBusy(false)
      })
      checkout.open()
    } catch (paymentError) {
      setError(paymentError instanceof Error ? paymentError.message : t('Subscription payment could not be completed.'))
      setBusy(false)
    }
  }

  return <div className="module-page subscription-page">
    <div className="module-header"><div><p className="eyebrow muted">{t('BILLING PLAN')}</p><h1>{t('Shop subscription')}</h1><p>{t('Activate billing for your shop with a simple 30-day plan.')}</p></div></div>
    <section className="subscription-card">
      <div className="subscription-card-heading"><span className="subscription-icon"><CreditCard size={21} /></span><span className={`status-pill ${active ? 'paid' : 'pending'}`}>{loading ? t('Checking status…') : active ? t('Active') : t('Payment required')}</span></div>
      <p className="subscription-business-name">{businessName}</p>
      <p className="eyebrow muted">{t('30-DAY BILLING ACCESS')}</p>
      <div className="subscription-price"><strong>₹299</strong><span>{t('for 30 days')}</span></div>
      <p className="subscription-description">{t('Add and manage products for free. An active subscription is required to create invoices and process sales.')}</p>
      <p className="subscription-description">{t('Renewals are manual. No automatic charge is made.')}</p>
      {expiresAt && <p className="subscription-expiry">{active ? t('Your plan expires on') : t('Your plan expired on')} <strong>{new Intl.DateTimeFormat(dateLocale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(expiresAt))}</strong></p>}
      {active && <div className="subscription-countdown" role="timer" aria-label={`${countdownDays} days, ${countdownHours} hours, ${countdownMinutes} minutes, ${countdownRemainingSeconds} seconds remaining`}>
        <div className="subscription-countdown-heading"><span><Clock3 size={16} /></span><strong>{t('Time remaining')}</strong></div>
        <div className="subscription-countdown-grid">
          <div><strong>{String(countdownDays).padStart(2, '0')}</strong><span>{t('Days')}</span></div>
          <div><strong>{String(countdownHours).padStart(2, '0')}</strong><span>{t('Hours')}</span></div>
          <div><strong>{String(countdownMinutes).padStart(2, '0')}</strong><span>{t('Minutes')}</span></div>
          <div><strong>{String(countdownRemainingSeconds).padStart(2, '0')}</strong><span>{t('Seconds')}</span></div>
        </div>
      </div>}
      {role === 'owner'
        ? <button className={`button button-primary subscription-pay-button${active ? ' subscription-renewal-locked' : ''}`} onClick={() => void startPayment()} disabled={loading || busy || active}>{busy ? t('Opening secure checkout…') : active ? t('Renew for ₹299') : expiresAt ? t('Renew for ₹299') : t('Pay ₹299 and start billing')} {!busy && <CreditCard size={15} />}</button>
        : <p className="subscription-owner-note">{t('Ask the shop owner to activate or renew the subscription.')}</p>}
      <div className="subscription-note"><ShieldCheck size={16} /><span>{t('Payments are securely processed by Razorpay. Access starts only after payment verification.')}</span></div>
      <p className="subscription-legal-links"><Link to="/subscription-plan">Plan details</Link><Link to="/terms">Terms</Link><Link to="/privacy-policy">Privacy</Link></p>
      {message && <div className="form-message form-success" role="status">{message}</div>}
      {error && <div className="form-message form-error" role="alert">{error}</div>}
    </section>
    <button className="button button-secondary subscription-refresh" type="button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={14} /> {t('Refresh subscription status')}</button>
  </div>
}
