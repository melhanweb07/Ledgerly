import { lazy, Suspense, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowDownLeft, ArrowRight, BarChart3, Bell, Boxes, Building2, CalendarDays, Check, ChevronDown,
  CircleHelp, ClipboardList, CreditCard, FileText, LayoutDashboard, LockKeyhole, LogOut, Menu, Clock3,
  PackageX, Settings2, ShieldCheck, ShoppingBag, Sparkles, Store, TrendingUp, Users,
  X,
} from 'lucide-react'
import { useAuth } from './auth/AuthProvider'
import { supabase, supabaseConfigured } from './lib/supabase'
import { localeForLanguage, useLanguage, type AppLanguage } from './i18n/LanguageContext'
const LandingPage = lazy(() => import('./components/LandingPage'))
const BillingPage = lazy(() => import('./components/BillingPage'))
const PublicShopPage = lazy(() => import('./components/PublicShopPage'))
import { PwaInstallButton } from './components/PwaControls'
import { isTamilNaduState, tamilNaduDistricts } from './data/tamilNaduDistricts'
const DashboardCharts = lazy(() => import('./components/DashboardCharts'))
const SubscriptionPage = lazy(() => import('./components/SubscriptionPage'))
const SuperAdminPage = lazy(() => import('./components/SuperAdminPage'))
import LegalPages, { isLegalPagePath, LEGAL_PRIVACY_VERSION, LEGAL_TERMS_VERSION } from './components/LegalPages'
const ProductsPage = lazy(() => import('./components/WorkspaceModules').then((module) => ({ default: module.ProductsPage })))
const OrdersPage = lazy(() => import('./components/WorkspaceModules').then((module) => ({ default: module.OrdersPage })))
const CustomersPage = lazy(() => import('./components/WorkspaceModules').then((module) => ({ default: module.CustomersPage })))
const TransactionsPage = lazy(() => import('./components/WorkspaceModules').then((module) => ({ default: module.TransactionsPage })))
const ReportsPage = lazy(() => import('./components/WorkspaceModules').then((module) => ({ default: module.ReportsPage })))
const SettingsPage = lazy(() => import('./components/WorkspaceModules').then((module) => ({ default: module.SettingsPage })))

type Member = {
  business_id: string
  role: 'owner' | 'admin' | 'cashier'
  businesses: { id: string; name: string; business_type: string } | null
}

const navigation = [
  { title: 'Workspace', items: [{ label: 'Overview', path: '/app', icon: LayoutDashboard }, { label: 'Billing', path: '/app/billing', icon: ShoppingBag }] },
  { title: 'Manage', items: [{ label: 'Products', path: '/app/products', icon: Boxes }, { label: 'Orders', path: '/app/orders', icon: ClipboardList }, { label: 'Customers', path: '/app/customers', icon: Users }, { label: 'Transactions', path: '/app/transactions', icon: FileText }] },
  { title: 'Business', items: [{ label: 'Subscription', path: '/app/subscription', icon: CreditCard }, { label: 'Reports', path: '/app/reports', icon: BarChart3 }, { label: 'Settings', path: '/app/settings', icon: Settings2 }] },
]
const PLATFORM_ADMIN_EMAIL = 'melhan922@gmail.com'

function App() {
  const { user, loading } = useAuth()
  const location = useLocation()
  const [member, setMember] = useState<Member | null>(null)
  const [workspaceLoading, setWorkspaceLoading] = useState(false)
  const [workspaceError, setWorkspaceError] = useState('')

  useEffect(() => {
    let active = true
    if (!user || !supabase) {
      setMember(null)
      setWorkspaceLoading(false)
      return
    }
    setWorkspaceLoading(true)
    setWorkspaceError('')
    void supabase
      .from('business_members')
      .select('business_id, role, businesses(id, name, business_type)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return
        if (error) setWorkspaceError(error.message)
        setMember(data as Member | null)
        setWorkspaceLoading(false)
      })
    return () => { active = false }
  }, [user])

  if (loading) return <LoadingScreen />
  if (isLegalPagePath(location.pathname)) return <LegalPages />

  if (user && location.pathname === '/') return <Navigate to="/app" replace />
  const isLandingRoute = location.pathname === '/' || location.pathname === '/home'
  const isPublicRoute = location.pathname === '/login' || location.pathname === '/signup'
  const isPublicShopRoute = location.pathname.startsWith('/shop/')
  if (!user && !isLandingRoute && !isPublicRoute && !isPublicShopRoute) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (user && isPublicRoute) return <Navigate to="/app" replace />
  if (!user) return <Suspense fallback={<LoadingScreen />}><Routes><Route path="/" element={<LandingPage />} /><Route path="/home" element={<LandingPage />} /><Route path="/login" element={<AuthPage mode="login" />} /><Route path="/signup" element={<AuthPage mode="signup" />} /><Route path="/shop/:businessId" element={<PublicShopPage />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes></Suspense>
  if (workspaceLoading) return <LoadingScreen />
  if (workspaceError) return <ErrorScreen title="Could not load your workspace" message={workspaceError} />
  if (!member && location.pathname !== '/setup' && location.pathname !== '/super-admin' && !isPublicShopRoute) return <Navigate to="/setup" replace />
  if (member && location.pathname === '/setup') return <Navigate to="/app" replace />

  return (
    <Suspense fallback={<LoadingScreen />}><Routes>
      <Route path="/home" element={<LandingPage />} />
      <Route path="/setup" element={<SetupPage onCreated={() => window.location.assign('/app')} />} />
      <Route path="/super-admin" element={<SuperAdminPage />} />
      <Route path="/shop/:businessId" element={<PublicShopPage />} />
      <Route path="/app/*" element={<Workspace member={member} />} />
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes></Suspense>
  )
}

function LoadingScreen() {
  return <main className="loading-screen"><span className="brand-mark"><Store size={20} /></span><span className="loading-line" /></main>
}

function ErrorScreen({ title, message }: { title: string; message: string }) {
  return <main className="center-screen"><div className="error-card"><ShieldCheck size={26} /><h1>{title}</h1><p>{message}</p><button className="button button-primary" onClick={() => window.location.reload()}>Try again</button></div></main>
}

function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const location = useLocation()
  const [isSignup, setIsSignup] = useState(mode === 'signup')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [legalAccepted, setLegalAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  async function signInAsPlatformAdmin() {
    setError('')
    setNotice('')
    if (!supabase) {
      setError('Connect Supabase to enable account access.')
      return
    }
    setBusy(true)
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/super-admin`,
        queryParams: { login_hint: PLATFORM_ADMIN_EMAIL },
      },
    })
    if (oauthError) {
      setBusy(false)
      setError(oauthError.message)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!supabase) {
      setError('Connect Supabase to enable account access. Copy .env.example to .env.local and add your project URL and anon key.')
      return
    }
    if (isSignup && !legalAccepted) {
      setError('Please agree to the Terms and Conditions and acknowledge the Privacy Policy to create an account.')
      return
    }
    setBusy(true)
    const result = isSignup
      ? await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: name,
              legal_accepted: true,
              terms_version: LEGAL_TERMS_VERSION,
              privacy_policy_version: LEGAL_PRIVACY_VERSION,
            },
          },
        })
      : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (result.error) {
      setError(result.error.message)
      return
    }
    if (isSignup && !result.data.session) {
      setNotice('Check your email to confirm your account, then sign in to create your business workspace.')
      return
    }
    const requestedPath = (location.state as { from?: string } | null)?.from
    window.location.assign(requestedPath?.startsWith('/') && !requestedPath.startsWith('//') ? requestedPath : '/app')
  }

  return (
    <main className="auth-page">
      <section className="auth-story">
        <Link className="brand brand-light" to="/login"><span className="brand-mark"><img src="/pwa-icon-192.png" alt="" /></span> NammaDukaan</Link>
        <div className="story-content">
          <div className="eyebrow"><Sparkles size={14} /> BILLING, MADE SIMPLE</div>
          <h1>Make every sale<br /><em>feel effortless.</em></h1>
          <p>One calm, intuitive workspace for the day-to-day of running your business.</p>
          <div className="story-proof"><span className="proof-check"><Check size={14} /></span> Built for independent businesses</div>
        </div>
        <div className="story-foot"><span>Simple tools. Better business.</span><span>01 — 03</span></div>
        <div className="story-decoration" aria-hidden="true"><div className="deco-orbit orbit-one" /><div className="deco-orbit orbit-two" /><span>₹</span></div>
      </section>
      <section className="auth-panel">
        <div className="auth-topline"><span>YOUR BUSINESS, IN GOOD HANDS</span><span className="secure-label"><LockKeyhole size={13} /> Secure access</span></div>
        <div className="auth-form-wrap">
          <div className="form-icon auth-form-logo"><img src="/pwa-icon-192.png" alt="" /></div>
          <p className="eyebrow muted">{isSignup ? 'GET STARTED' : 'WELCOME BACK'}</p>
          <h2>{isSignup ? 'Create your account' : 'Sign in to NammaDukaan'}</h2>
          <p className="form-subtitle">{isSignup ? 'Start with your email. Your workspace comes next.' : 'Your business is ready when you are.'}</p>
          {!supabaseConfigured && <div className="config-hint"><CircleHelp size={16} /><span>Supabase is not configured yet. Add credentials to <code>.env.local</code> to enable sign-in.</span></div>}
          <form onSubmit={submit} className="auth-form">
            {isSignup && <label>Your name<input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Aanya Sharma" required /></label>}
            <label>Email address<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@yourbusiness.com" required /></label>
            <label>Password<input type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" minLength={8} required /></label>
            {isSignup && <div className="signup-consent">
              <input id="legal-consent" type="checkbox" checked={legalAccepted} onChange={(event) => setLegalAccepted(event.target.checked)} required />
              <div><label htmlFor="legal-consent">I agree to the Terms and Conditions and Privacy Policy.</label><div><Link to="/terms" target="_blank" rel="noreferrer">Read Terms</Link>{' · '}<Link to="/privacy-policy" target="_blank" rel="noreferrer">Privacy Policy</Link>{' · '}<Link to="/subscription-plan" target="_blank" rel="noreferrer">Subscription plan</Link></div></div>
            </div>}
            {error && <div className="form-message form-error">{error}</div>}
            {notice && <div className="form-message form-success">{notice}</div>}
            <button className="button button-primary auth-submit" disabled={busy}>{busy ? 'Please wait…' : isSignup ? 'Create account' : 'Sign in'}<ArrowRight size={17} /></button>
          </form>
          {!isSignup && <div className="admin-auth-option"><span>Platform administrator?</span><button type="button" className="button button-secondary" onClick={() => void signInAsPlatformAdmin()} disabled={busy}><GoogleMark /> Continue with Google</button><small>Use the authorized admin Google account.</small></div>}
          <div className="auth-switch">{isSignup ? 'Already have an account?' : 'New to NammaDukaan?'} <button onClick={() => { setIsSignup(!isSignup); setLegalAccepted(false); setError(''); setNotice('') }}>{isSignup ? 'Sign in' : 'Create an account'}</button></div>
        </div>
        <div className="auth-legal"><span>© 2026 NammaDukaan</span><span><Link to="/privacy-policy">Privacy</Link>&nbsp; · &nbsp;<Link to="/terms">Terms</Link>&nbsp; · &nbsp;<Link to="/subscription-plan">Plan</Link></span></div>
      </section>
    </main>
  )
}

function GoogleMark() {
  return <svg aria-hidden="true" viewBox="0 0 48 48" width="16" height="16"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.27 5.48-4.77 7.18l7.71 5.98c4.5-4.16 7.1-10.29 7.1-17.63Z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.75-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.82l-7.72-5.98c-2.14 1.44-4.89 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>
}

function SetupPage({ onCreated }: { onCreated: () => void }) {
  const { user } = useAuth()
  const [businessName, setBusinessName] = useState('')
  const [businessType, setBusinessType] = useState('retail')
  const [customBusinessType, setCustomBusinessType] = useState('')
  const [state, setState] = useState('')
  const [district, setDistrict] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function createWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !user) return
    const tamilNadu = isTamilNaduState(state)
    if (tamilNadu && !district) {
      setError('Select your district.')
      return
    }
    if (businessType === 'custom' && !customBusinessType.trim()) {
      setError('Describe your business type.')
      return
    }
    setBusy(true)
    setError('')
    const { error: rpcError } = await supabase.rpc('create_business_for_current_user_with_location', {
      business_name: businessName.trim(),
      business_type: businessType === 'custom' ? `custom:${customBusinessType.trim()}` : businessType,
      business_state: tamilNadu ? 'Tamil Nadu' : state.trim(),
      business_district: tamilNadu ? district : null,
    })
    setBusy(false)
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    onCreated()
  }

  return (
    <main className="setup-page">
      <Link className="brand" to="/app"><span className="brand-mark"><Store size={19} /></span> NammaDukaan</Link>
      <div className="setup-card">
        <div className="form-icon"><Building2 size={21} /></div>
        <p className="eyebrow muted">FIRST, THE BASICS</p>
        <h1>Let’s set up your shop.</h1>
        <p className="form-subtitle">A few details create a private workspace for your business.</p>
        <form className="auth-form" onSubmit={createWorkspace}>
          <label>Business name<input value={businessName} onChange={(event) => setBusinessName(event.target.value)} placeholder="e.g. Green Basket Market" required maxLength={120} /></label>
          <label>Business type<select value={businessType} onChange={(event) => setBusinessType(event.target.value)}><option value="retail">General retail</option><option value="grocery">Grocery & supermarket</option><option value="chicken">Chicken shop</option><option value="clothing">Clothing & fashion</option><option value="restaurant">Restaurant & café</option><option value="bakery">Bakery</option><option value="electronics">Electronics</option><option value="hardware">Hardware</option><option value="pharmacy">Pharmacy</option><option value="stationery">Stationery</option><option value="other">Other</option><option value="custom">Custom</option></select></label>
          {businessType === 'custom' && <label>Describe your business<input value={customBusinessType} onChange={(event) => setCustomBusinessType(event.target.value)} placeholder="e.g. Pet supplies, mobile accessories" required maxLength={100} /></label>}
          <label>State<input value={state} onChange={(event) => { setState(event.target.value); if (!isTamilNaduState(event.target.value)) setDistrict('') }} placeholder="Enter your state" required maxLength={100} /></label>
          {isTamilNaduState(state) && <label>District<select value={district} onChange={(event) => setDistrict(event.target.value)} required><option value="">Select your district</option>{tamilNaduDistricts.map((districtName) => <option key={districtName} value={districtName}>{districtName}</option>)}</select></label>}
          {error && <div className="form-message form-error">{error}</div>}
          <button className="button button-primary auth-submit" disabled={busy || !supabase}>{busy ? 'Creating workspace…' : 'Create workspace'}<ArrowRight size={17} /></button>
        </form>
        <p className="privacy-note"><ShieldCheck size={15} /> Your business data is private to your workspace.</p>
      </div>
    </main>
  )
}

function Workspace({ member }: { member: Member | null }) {
  const { user } = useAuth()
  const { language, setLanguage, t } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [newOrderCount, setNewOrderCount] = useState<number | null>(null)
  const [authActionError, setAuthActionError] = useState('')
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)
  const business = member?.businesses
  const displayName = user?.user_metadata.full_name || user?.email?.split('@')[0] || 'Team member'

  useEffect(() => {
    let active = true
    let latestRequest = 0
    const client = supabase
    const businessId = member?.business_id
    if (!client || !businessId) {
      setNewOrderCount(null)
      return
    }

    const refreshNewOrderCount = async () => {
      const request = ++latestRequest
      const { count, error } = await client
        .from('public_shop_orders')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', businessId)
        .eq('status', 'pending')
      if (active && request === latestRequest) setNewOrderCount(error ? null : count ?? 0)
    }

    void refreshNewOrderCount()
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refreshNewOrderCount()
    }
    const refreshInterval = window.setInterval(refreshWhenVisible, 15000)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    const channel = client
      .channel(`sidebar-orders-${businessId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'public_shop_orders',
        filter: `business_id=eq.${businessId}`,
      }, () => void refreshNewOrderCount())
      .subscribe()

    return () => {
      active = false
      window.clearInterval(refreshInterval)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      void client.removeChannel(channel)
    }
  }, [member?.business_id, location.pathname])

  useEffect(() => {
    let active = true
    if (!supabase) return
    void supabase.rpc('is_platform_admin').then(({ data, error }) => {
      if (active && !error) setIsPlatformAdmin(Boolean(data))
    })
    return () => { active = false }
  }, [user?.id])

  useEffect(() => {
    let active = true
    if (!supabase || !member?.business_id) return
    void supabase.from('business_settings').select('language_code')
      .eq('business_id', member.business_id).maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          console.error('Unable to load workspace language:', error.message)
          return
        }
        if (active && (data?.language_code === 'en' || data?.language_code === 'hi' || data?.language_code === 'ta')) {
          setLanguage(data.language_code)
        }
      })
    return () => { active = false }
  }, [member?.business_id, setLanguage])

  async function changeLanguage(nextLanguage: AppLanguage) {
    setLanguage(nextLanguage)
    if (!supabase || !member?.business_id) return
    const { error } = await supabase.from('business_settings').upsert(
      { business_id: member.business_id, language_code: nextLanguage },
      { onConflict: 'business_id' },
    )
    if (error) setAuthActionError(t('Could not save language') + `: ${error.message}`)
    else setAuthActionError('')
  }

  async function signOut() {
    if (supabase) {
      const { error } = await supabase.auth.signOut()
      if (error) {
        setAuthActionError(error.message)
        return
      }
    }
    navigate('/login', { replace: true })
  }

  return (
    <div className="workspace">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand"><Link className="brand" to="/app"><span className="brand-mark"><img src="/pwa-maskable-512.png" alt="" /></span> NammaDukaan</Link><button className="icon-button mobile-close" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><X size={18} /></button></div>
        <button className="business-switcher"><span className="business-avatar">{business?.name.slice(0, 1).toUpperCase() || 'N'}</span><span className="business-info"><strong>{business?.name || 'Your business'}</strong><small>{member?.role === 'owner' ? 'Owner workspace' : 'Business workspace'}</small></span><ChevronDown size={15} /></button>
        <nav className="main-nav" aria-label="Main navigation">
          {navigation.map((group) => <div className="nav-group" key={group.title}><span className="nav-heading">{t(group.title)}</span>{group.items.map(({ label, path, icon: Icon }) => <Link key={path} to={path} onClick={() => setMenuOpen(false)} className={`nav-link ${location.pathname === path ? 'nav-active' : ''}`} aria-label={label === 'Orders' && newOrderCount ? `${t(label)}, ${newOrderCount} ${t('new orders')}` : undefined}><Icon size={18} strokeWidth={1.8} /><span>{t(label)}</span>{label === 'Billing' && <span className="nav-new">POS</span>}{label === 'Orders' && newOrderCount !== null && newOrderCount > 0 && <span className="nav-order-count">{newOrderCount > 99 ? '99+' : newOrderCount}</span>}</Link>)}</div>)}
          {isPlatformAdmin && <div className="nav-group"><span className="nav-heading">{t('Platform')}</span><Link to="/super-admin" onClick={() => setMenuOpen(false)} className={`nav-link ${location.pathname === '/super-admin' ? 'nav-active' : ''}`}><ShieldCheck size={18} strokeWidth={1.8} /><span>{t('Super Admin')}</span></Link></div>}
        </nav>
        <div className="sidebar-bottom"><label className="workspace-language"><span>{t('Language')}</span><select value={language} onChange={(event) => void changeLanguage(event.target.value as AppLanguage)} aria-label={t('Interface language')}><option value="en">{t('English')}</option><option value="hi">{t('Hindi')}</option><option value="ta">{t('Tamil')}</option></select></label><div className="help-card"><div className="help-icon"><CircleHelp size={17} /></div><strong>{t('Need a hand?')}</strong><span>{t('We’re here to help you get started.')}</span><button>{t('Visit help center')} <ArrowRight size={13} /></button></div><div className="user-profile"><div className="user-avatar">{displayName.slice(0, 1).toUpperCase()}</div><div className="user-details"><strong>{displayName}</strong><span>{user?.email}</span></div><button className="icon-button" onClick={signOut} aria-label={t('Sign out')}><LogOut size={17} /></button></div></div>
      </aside>
      {menuOpen && <button className="sidebar-scrim" onClick={() => setMenuOpen(false)} aria-label="Close navigation overlay" />}
      <main className="main-content">
        <header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMenuOpen(true)} aria-label={t('Open navigation')}><Menu size={19} /></button><div className="breadcrumb"><span>{t('Workspace')}</span><span className="breadcrumb-slash">/</span><strong>{t(pageTitle(location.pathname))}</strong></div><div className="topbar-actions"><label className="topbar-language" aria-label={t('Interface language')}><span>{t('Language')}</span><select value={language} onChange={(event) => void changeLanguage(event.target.value as AppLanguage)}><option value="en">EN</option><option value="hi">हि</option><option value="ta">த</option></select></label><div className="today-label">{new Intl.DateTimeFormat(localeForLanguage(language), { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}</div><button className="icon-button notification-button" aria-label={t('Notifications')}><Bell size={18} /><i /></button><div className="topbar-divider" /><button className="topbar-user" onClick={signOut}><span className="user-avatar small-avatar">{displayName.slice(0, 1).toUpperCase()}</span><ChevronDown size={14} /></button></div></header>
        {authActionError && <div className="form-message form-error workspace-alert" role="alert">{authActionError}</div>}
        {location.pathname === '/app'
          ? <Dashboard businessId={member?.business_id ?? ''} businessName={business?.name ?? 'Your business'} displayName={displayName} />
          : location.pathname === '/app/billing'
            ? <BillingPage businessId={member?.business_id ?? ''} businessName={business?.name ?? 'Your business'} />
            : location.pathname === '/app/products'
              ? <ProductsPage businessId={member?.business_id ?? ''} businessName={business?.name ?? 'Your business'} businessType={member?.businesses?.business_type ?? 'retail'} />
              : location.pathname === '/app/orders'
                ? <OrdersPage businessId={member?.business_id ?? ''} businessName={business?.name ?? 'Your business'} />
                : location.pathname === '/app/subscription'
                  ? <SubscriptionPage businessId={member?.business_id ?? ''} businessName={business?.name ?? 'Your business'} role={member?.role ?? 'cashier'} />
              : location.pathname === '/app/customers'
                ? <CustomersPage businessId={member?.business_id ?? ''} businessName={business?.name ?? 'Your business'} />
                : location.pathname === '/app/transactions'
                  ? <TransactionsPage businessId={member?.business_id ?? ''} businessName={business?.name ?? 'Your business'} />
                  : location.pathname === '/app/reports'
                    ? <ReportsPage businessId={member?.business_id ?? ''} businessName={business?.name ?? 'Your business'} />
                    : location.pathname === '/app/settings'
                      ? <SettingsPage businessId={member?.business_id ?? ''} businessName={business?.name ?? 'Your business'} businessType={business?.business_type ?? 'retail'} />
                      : <ComingSoonPage title={pageTitle(location.pathname)} />}
        <footer className="workspace-legal-footer">
          <span>© 2026 NammaDukaan</span>
          <nav aria-label="Legal links"><Link to="/terms">Terms and Conditions</Link><Link to="/privacy-policy">Privacy Policy</Link></nav>
        </footer>
      </main>
    </div>
  )
}

function pageTitle(path: string) {
  const current = navigation.flatMap((group) => group.items).find((item) => item.path === path)
  return current?.label ?? (path === '/setup' ? 'Setup' : 'Overview')
}

type DashboardPeriod = 'today' | 'week' | 'month' | 'year'
type DashboardInvoice = {
  id: string
  invoice_number: string
  customer_name: string | null
  grand_total: number | string
  created_at: string
  status: string
}
type DashboardTrendPoint = { label: string; sales: number; invoices: number }
type DashboardStatusPoint = { status: string; label: string; count: number }
type DashboardRecentInvoice = Pick<DashboardInvoice, 'id' | 'invoice_number' | 'customer_name' | 'grand_total' | 'created_at'>

function dashboardRange(period: DashboardPeriod, now: Date) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const start = period === 'today'
    ? today
    : period === 'week'
      ? new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6)
      : period === 'month'
        ? new Date(today.getFullYear(), today.getMonth(), 1)
        : new Date(today.getFullYear(), 0, 1)
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  return { start, end, today }
}

function dashboardTrend(
  period: DashboardPeriod,
  invoices: DashboardInvoice[],
  start: Date,
  today: Date,
  locale: string,
): DashboardTrendPoint[] {
  const count = period === 'today' ? 1 : period === 'week' ? 7 : period === 'month' ? today.getDate() : today.getMonth() + 1
  const points = Array.from({ length: count }, (_, index) => {
    const date = period === 'year'
      ? new Date(today.getFullYear(), index, 1)
      : new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
    return {
      label: period === 'today'
        ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(date)
        : period === 'week'
        ? new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date)
        : period === 'month'
          ? String(date.getDate())
          : new Intl.DateTimeFormat(locale, { month: 'short' }).format(date),
      sales: 0,
      invoices: 0,
    }
  })

  for (const invoice of invoices) {
    const date = new Date(invoice.created_at)
    const index = period === 'today'
      ? 0
      : period === 'year'
        ? date.getMonth()
        : period === 'month'
          ? date.getDate() - 1
          : Math.floor((new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() - start.getTime()) / 86_400_000)
    const point = points[index]
    if (!point) continue
    point.invoices += 1
    if (invoice.status === 'paid') point.sales += Number(invoice.grand_total)
  }
  return points
}

function Dashboard({ businessId, businessName, displayName }: { businessId: string; businessName: string; displayName: string }) {
  const navigate = useNavigate()
  const { language, t } = useLanguage()
  const [period, setPeriod] = useState<DashboardPeriod>('week')
  const [loading, setLoading] = useState(true)
  const [dashboardError, setDashboardError] = useState('')
  const [metrics, setMetrics] = useState({
    todaySales: 0, todayInvoices: 0, totalInvoices: 0, customers: 0, activeProducts: 0,
    disabledProducts: 0, periodSales: 0, periodInvoices: 0,
  })
  const [trend, setTrend] = useState<DashboardTrendPoint[]>([])
  const [statusMix, setStatusMix] = useState<DashboardStatusPoint[]>([])
  const [recent, setRecent] = useState<DashboardRecentInvoice[]>([])
  const [pickupOrders, setPickupOrders] = useState<Array<{ id: string; order_number: string; customer_name: string; pickup_at: string }>>([])

  useEffect(() => {
    let active = true
    const client = supabase
    if (!client || !businessId) {
      setLoading(false)
      setDashboardError(t('Supabase is not configured.'))
      return () => { active = false }
    }

    setLoading(true)
    setDashboardError('')
    const now = new Date()
    const { start, end, today } = dashboardRange(period, now)
    const loadPeriodInvoices = async () => {
      const invoices: DashboardInvoice[] = []
      for (let offset = 0; ; offset += 1000) {
        const result = await client.from('invoices')
          .select('id,invoice_number,customer_name,grand_total,created_at,status')
          .eq('business_id', businessId)
          .gte('created_at', start.toISOString())
          .lt('created_at', end.toISOString())
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .range(offset, offset + 999)
        if (result.error) throw new Error(result.error.message)
        invoices.push(...((result.data ?? []) as DashboardInvoice[]))
        if ((result.data ?? []).length < 1000) break
      }
      return invoices
    }

    void Promise.all([
      client.from('invoices').select('id', { count: 'exact', head: true }).eq('business_id', businessId),
      client.from('customers').select('id', { count: 'exact', head: true }).eq('business_id', businessId),
      client.from('products').select('id', { count: 'exact', head: true }).eq('business_id', businessId).eq('is_active', true),
      client.from('products').select('id', { count: 'exact', head: true }).eq('business_id', businessId).eq('is_active', false),
      client.from('invoices').select('id,invoice_number,customer_name,grand_total,created_at')
        .eq('business_id', businessId).order('created_at', { ascending: false }).limit(5),
      client.from('public_shop_orders').select('id,order_number,customer_name,pickup_at')
        .eq('business_id', businessId).in('status', ['pending', 'accepted', 'ready'])
        .not('pickup_at', 'is', null).order('pickup_at', { ascending: true }).limit(5),
      loadPeriodInvoices(),
    ]).then(([invoiceCountResult, customerResult, activeProductsResult, disabledProductsResult, recentResult, pickupResult, periodInvoices]) => {
      if (!active) return
      const failedResult = [invoiceCountResult, customerResult, activeProductsResult, disabledProductsResult, recentResult, pickupResult]
        .find((result) => result.error)
      if (failedResult?.error) throw new Error(failedResult.error.message)

      const invoices = periodInvoices as DashboardInvoice[]
      const paidInvoices = invoices.filter((invoice) => invoice.status === 'paid')
      const todayKey = today.toDateString()
      const todayInvoices = invoices.filter((invoice) => new Date(invoice.created_at).toDateString() === todayKey)
      const todaySales = todayInvoices
        .filter((invoice) => invoice.status === 'paid')
        .reduce((sum, invoice) => sum + Number(invoice.grand_total), 0)
      const statusCounts = new Map<string, number>()
      for (const invoice of invoices) statusCounts.set(invoice.status, (statusCounts.get(invoice.status) ?? 0) + 1)
      const statusLabels: Record<string, string> = {
        paid: t('Paid'),
        pending: t('Pending'),
        partially_refunded: t('Partially refunded'),
        refunded: t('Refunded'),
        void: t('Voided'),
      }

      setMetrics({
        todaySales,
        todayInvoices: todayInvoices.length,
        totalInvoices: invoiceCountResult.count ?? 0,
        customers: customerResult.count ?? 0,
        activeProducts: activeProductsResult.count ?? 0,
        disabledProducts: disabledProductsResult.count ?? 0,
        periodSales: paidInvoices.reduce((sum, invoice) => sum + Number(invoice.grand_total), 0),
        periodInvoices: invoices.length,
      })
      setTrend(dashboardTrend(period, invoices, start, today, localeForLanguage(language)))
      setStatusMix([...statusCounts].map(([status, count]) => ({
        status,
        label: statusLabels[status] ?? status,
        count,
      })))
      setRecent((recentResult.data ?? []) as DashboardRecentInvoice[])
      setPickupOrders((pickupResult.data ?? []) as Array<{ id: string; order_number: string; customer_name: string; pickup_at: string }>)
    }).catch((loadError: unknown) => {
      if (active) setDashboardError(loadError instanceof Error ? loadError.message : t('Could not load business overview.'))
    }).finally(() => {
      if (active) setLoading(false)
    })

    return () => { active = false }
  }, [businessId, language, period, t])

  const currency = (value: number) => new Intl.NumberFormat(localeForLanguage(language), {
    style: 'currency', currency: 'INR', maximumFractionDigits: 0,
  }).format(value)

  return (
    <div className="dashboard-page">
      <div className="welcome-row"><div><p className="eyebrow muted">{new Intl.DateTimeFormat(localeForLanguage(language), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date()).toUpperCase()}</p><h1>{language === 'hi' ? `${displayName.split(' ')[0]} जी, नमस्ते` : language === 'ta' ? `வணக்கம், ${displayName.split(' ')[0]}` : `${greeting()}, ${displayName.split(' ')[0]}`} <span className="wave">✦</span></h1><p className="welcome-subtitle">{t('Here’s your business at a glance.')}</p></div><button className="button button-primary" onClick={() => navigate('/app/billing')}><ShoppingBag size={17} /> {t('Start a bill')}</button></div>
      <div className="dashboard-overview-heading">
        <div><h2>{t('Your overview')}</h2><p>{businessName} · {t('Business performance and catalog health at a glance.')}</p></div>
        <label className="dashboard-period-filter"><CalendarDays size={15} /><span className="sr-only">{t('Sales report period')}</span><select value={period} onChange={(event) => setPeriod(event.target.value as DashboardPeriod)}><option value="today">{t('Today')}</option><option value="week">{t('Last 7 days')}</option><option value="month">{t('This month')}</option><option value="year">{t('This year')}</option></select><ChevronDown size={14} /></label>
      </div>
      {dashboardError && <div className="form-message form-error" role="alert">{dashboardError}</div>}
      <section className="dashboard-metric-grid" aria-label={t('Business metrics')}>
        <MetricCard label={t('Today’s sales')} value={loading ? '—' : currency(metrics.todaySales)} icon={<ArrowDownLeft size={17} />} detail={t('Paid invoices created today')} />
        <MetricCard label={t('Invoices created today')} value={loading ? '—' : String(metrics.todayInvoices)} icon={<FileText size={17} />} detail={t('All invoice statuses')} />
        <MetricCard label={t('Invoices created')} value={loading ? '—' : String(metrics.totalInvoices)} icon={<FileText size={17} />} detail={t('All-time invoice count')} />
        <MetricCard label={t('Customers')} value={loading ? '—' : String(metrics.customers)} icon={<Users size={17} />} detail={t('Registered customers')} />
        <MetricCard label={t('Products available')} value={loading ? '—' : String(metrics.activeProducts)} icon={<Boxes size={17} />} detail={t('Active products in catalog')} />
        <MetricCard label={t('Products disabled')} value={loading ? '—' : String(metrics.disabledProducts)} icon={<PackageX size={17} />} detail={t('Hidden from ordering and billing')} />
        <MetricCard label={t('Sales in selected period')} value={loading ? '—' : currency(metrics.periodSales)} icon={<TrendingUp size={17} />} detail={`${metrics.periodInvoices} ${t('invoices in selected period')}`} />
      </section>
      <Suspense fallback={<div className="dashboard-chart-loading">{t('Loading reports…')}</div>}>
        <DashboardCharts loading={loading} trend={trend} statusMix={statusMix} periodInvoices={metrics.periodInvoices} periodSales={metrics.periodSales} language={language} t={t} currency={currency} />
      </Suspense>
      {pickupOrders.length > 0 &&       <section className="activity-card pickup-dashboard-card"><div className="activity-header"><div><h2>{t('Upcoming pickups')}</h2><p>{t('Customer-requested pickup times for open orders.')}</p></div><button className="text-button" onClick={() => navigate('/app/orders')}>{t('View orders')} <ArrowRight size={14} /></button></div><div className="recent-list">{pickupOrders.map((order) => <button key={order.id} onClick={() => navigate('/app/orders')}><span className="recent-icon"><Clock3 size={15} /></span><span><strong>{order.order_number} · {order.customer_name}</strong><small>{new Date(order.pickup_at).toLocaleTimeString(localeForLanguage(language), { hour: 'numeric', minute: '2-digit' })}</small></span><b>{t('Pickup')}</b></button>)}</div></section>}
      <section className="activity-card"><div className="activity-header"><div><h2>{t('Recent activity')}</h2><p>{t('Your latest business transactions will appear here.')}</p></div><button className="text-button" onClick={() => navigate('/app/transactions')}>{t('View all')} <ArrowRight size={14} /></button></div>{recent.length === 0 ? <div className="empty-activity"><span className="empty-icon"><FileText size={22} /></span><strong>{t('It’s a fresh start.')}</strong><span>{t('When you create your first bill, you’ll find it here.')}</span><button onClick={() => navigate('/app/billing')}>{t('Create your first bill')} <ArrowRight size={14} /></button></div> : <div className="recent-list">{recent.map((invoice) => <button key={invoice.id} onClick={() => navigate('/app/transactions')}><span className="recent-icon"><FileText size={15} /></span><span><strong>{invoice.invoice_number}</strong><small>{invoice.customer_name || t('Walk-in customer')} · {new Date(invoice.created_at).toLocaleTimeString(localeForLanguage(language), { hour: '2-digit', minute: '2-digit' })}</small></span><b>{currency(Number(invoice.grand_total))}</b></button>)}</div>}</section>
      <footer className="dashboard-footer"><div className="footer-credit"><span className="footer-credit-brand"><img src="/minah%20tech%20web%20logo.png" alt="MINAH TECH" /><span>Developed by <strong>MINAH TECH</strong></span></span><PwaInstallButton /></div><span>{t('Made for the way you work.')}</span><span><ShieldCheck size={14} /> {t('Your data is securely separated by business')}</span></footer>
    </div>
  )
}

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function MetricCard({ label, value, icon, detail }: { label: string; value: string; icon: ReactNode; detail: string }) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><span className="metric-icon">{icon}</span></div><strong className="metric-value">{value}</strong><span className="metric-detail">{detail}</span></article>
}

function ComingSoonPage({ title }: { title: string }) {
  return <div className="coming-page"><div className="coming-mark"><Sparkles size={22} /></div><p className="eyebrow muted">COMING UP NEXT</p><h1>{title}</h1><p>This part of your workspace is being prepared. Your business setup is in place, so this module can connect to your real data as it’s built.</p><Link className="button button-secondary" to="/app">Back to overview <ArrowRight size={16} /></Link></div>
}

export default App
