import {
  ArrowRight, BarChart3, Check, ChevronRight, ClipboardList,
  CreditCard, PackageCheck, Pause, Play, ShieldCheck, ShoppingBag,
  Sparkles, Store, Users,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

const KoiFish3D = lazy(() => import('./KoiFish3D'))

const features = [
  { icon: ShoppingBag, title: 'Billing that feels familiar', text: 'Browse products like a shop, add them to a cart, and finish a bill in a few simple steps.' },
  { icon: PackageCheck, title: 'Keep your catalog in hand', text: 'Manage products, prices, availability, and stock from one straightforward workspace.' },
  { icon: ClipboardList, title: 'Orders and invoices together', text: 'Review customer orders, record payments, and generate an invoice when one is needed.' },
  { icon: BarChart3, title: 'Know how business is going', text: 'See sales, invoices, customer counts, and product availability in a clear overview.' },
]

const shopKinds = ['Grocery', 'Retail', 'Clothing', 'Bakery', 'Hardware', 'Cafe', 'Supermarket', 'Local stores']
const workflowTiles = [
  { title: 'Fresh produce', label: 'Catalog', art: 'produce' },
  { title: 'Customer order', label: 'Order', art: 'order' },
  { title: 'Quick checkout', label: 'Payment', art: 'payment' },
  { title: 'Invoice ready', label: 'Invoice', art: 'invoice' },
  { title: 'Growing sales', label: 'Insights', art: 'insights' },
]

export default function LandingPage() {
  const [compact, setCompact] = useState(false)
  const [playing, setPlaying] = useState(true)
  const [flightActive, setFlightActive] = useState(false)
  const flightActiveRef = useRef(false)
  const tickerTrackRef = useRef<HTMLDivElement>(null)
  const koiRef = useRef<HTMLDivElement>(null)
  const timelineRef = useRef<HTMLElement>(null)
  const sentenceRef = useRef<HTMLHeadingElement>(null)
  const playheadRef = useRef<HTMLDivElement>(null)
  const playheadTimeRef = useRef(2.4)
  const tileBlockRefs = useRef<Array<HTMLDivElement | null>>([])
  const sentenceSlotRefs = useRef<Array<HTMLSpanElement | null>>([])

  useEffect(() => {
    let active = true
    let frame = 0
    let previous = performance.now()
    let offset = 0
    let boost = 0
    let previousScroll = window.scrollY
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const hero = document.querySelector<HTMLElement>('.landing-hero')
    const koi = koiRef.current
    const charms = Array.from(document.querySelectorAll<HTMLElement>('.landing-charm'))
    const baseAngles = charms.map(() => -3)
    const angles = charms.map(() => 0)
    const velocities = charms.map(() => 0)
    const targets = charms.map(() => 0)
    let pointerInsideHero = false
    let pointer = { x: 0, y: 0 }
    const pageTop = (element: Element | null, offset: number) => element
      ? element.getBoundingClientRect().top + window.scrollY + offset
      : Number.POSITIVE_INFINITY
    const updateKoiPosition = () => {
      if (!koi || reducedMotion) return
      const mobile = window.innerWidth <= 820
      const viewportWidth = window.innerWidth
      const viewportHeight = window.innerHeight
      const baseSize = Math.min(mobile ? 200 : 300, Math.max(150, viewportWidth * .4))
      const stops = [
        { at: 0, x: .5, y: mobile ? .25 : .31, size: 1, angle: 0, opacity: .94 },
        { at: pageTop(timelineRef.current, viewportHeight * .55), x: .19, y: .78, size: .68, angle: -14, opacity: .6 },
        { at: pageTop(document.getElementById('how-it-works'), viewportHeight * .3), x: .81, y: .23, size: .64, angle: 13, opacity: .58 },
        { at: pageTop(document.getElementById('features'), viewportHeight * .3), x: .19, y: .78, size: .62, angle: -12, opacity: .58 },
        { at: pageTop(document.getElementById('pricing'), viewportHeight * .25), x: .81, y: .72, size: .68, angle: 14, opacity: .62 },
        { at: pageTop(document.querySelector('.landing-final-cta'), viewportHeight * .15), x: .24, y: .29, size: .78, angle: -8, opacity: .78 },
      ]

      let start = stops[0]
      let end = stops[0]
      for (let index = 1; index < stops.length; index += 1) {
        if (window.scrollY <= stops[index].at) {
          start = stops[index - 1]
          end = stops[index]
          break
        }
        start = stops[index]
        end = stops[index]
      }

      const progress = start === end
        ? 0
        : Math.max(0, Math.min(1, (window.scrollY - start.at) / Math.max(1, end.at - start.at)))
      const eased = progress * progress * (3 - 2 * progress)
      const lerp = (from: number, to: number) => from + (to - from) * eased
      const x = lerp(start.x, end.x)
      const y = lerp(start.y, end.y)
      const size = baseSize * lerp(start.size, end.size)
      const angle = lerp(start.angle, end.angle)
      const opacity = lerp(start.opacity, end.opacity)
      const facing = end.x >= start.x ? 1 : -1

      koi.style.left = `${x * viewportWidth}px`
      koi.style.top = `${y * viewportHeight}px`
      koi.style.width = `${size}px`
      koi.style.opacity = String(opacity)
      koi.style.transform = `translate(-50%, -50%) rotate(${angle}deg) scaleX(${facing})`
    }
    const onPointerMove = (event: PointerEvent) => {
      if (!hero || reducedMotion) return
      const bounds = hero.getBoundingClientRect()
      pointerInsideHero = event.clientY >= bounds.top && event.clientY <= bounds.bottom
      pointer = { x: event.clientX, y: event.clientY }
      charms.forEach((charm, index) => {
        if (!pointerInsideHero) {
          targets[index] = 0
          return
        }
        const charmBounds = charm.getBoundingClientRect()
        const dx = pointer.x - (charmBounds.left + charmBounds.width / 2)
        const dy = pointer.y - (charmBounds.top + charmBounds.height / 2)
        const distance = Math.hypot(dx, dy)
        const force = distance < 170 ? (1 - distance / 170) : 0
        targets[index] = Math.max(-18, Math.min(18, -Math.sign(dx || 1) * force * 18 + Math.max(-4, Math.min(4, dy * force * .025))))
      })
    }
    const onScroll = () => {
      const currentScroll = window.scrollY
      setCompact(currentScroll > 40)
      updateKoiPosition()
      boost += Math.abs(currentScroll - previousScroll) * 2.2
      const sentence = sentenceRef.current
      if (sentence) {
        const bounds = sentence.getBoundingClientRect()
        const visible = bounds.top < window.innerHeight && bounds.bottom > 0
        if (visible && currentScroll > previousScroll && !flightActiveRef.current) {
          flightActiveRef.current = true
          setFlightActive(true)
        }
        if (currentScroll < previousScroll && flightActiveRef.current) {
          flightActiveRef.current = false
          setFlightActive(false)
        }
      }
      previousScroll = currentScroll
    }

    const animateTicker = (now: number) => {
      if (!active) return
      const dt = Math.min((now - previous) / 1000, 0.05)
      previous = now
      const track = tickerTrackRef.current
      const list = track?.querySelector<HTMLElement>('.landing-ticker-list')
      if (track && list && track.getBoundingClientRect().top < window.innerHeight && track.getBoundingClientRect().bottom > 0 && !reducedMotion) {
        const speed = 70 + boost
        offset -= speed * dt * (window.innerWidth / 1536) * (window.innerWidth <= 820 ? 2.4 : 1)
        const wrapWidth = list.getBoundingClientRect().width
        if (wrapWidth > 0 && Math.abs(offset) >= wrapWidth) offset += wrapWidth
        track.style.setProperty('--ticker-offset', `${offset}px`)
      }
      if (!reducedMotion) {
        charms.forEach((charm, index) => {
          const acceleration = (targets[index] - angles[index]) * 22 - velocities[index] * 6
          velocities[index] += acceleration * dt
          angles[index] += velocities[index] * dt
          if (Math.abs(angles[index]) > .015 || Math.abs(velocities[index]) > .015) {
            const rotation = baseAngles[index] + angles[index]
            if (charm.classList.contains('landing-letter-charm')) {
              charm.style.setProperty('--charm-angle', `${rotation}deg`)
            } else {
              charm.style.transform = `rotate(${rotation}deg)`
            }
          }
        })
      }
      boost *= Math.pow(0.04, dt)
      frame = requestAnimationFrame(animateTicker)
    }

    const setFlightTransforms = () => {
      const timeline = timelineRef.current
      const heading = sentenceRef.current
      if (!timeline || !heading) return
      tileBlockRefs.current.forEach((block, index) => {
        const slot = sentenceSlotRefs.current[index]
        if (!block || !slot) return
        block.style.transition = 'none'
        block.style.transform = 'none'
        const from = block.getBoundingClientRect()
        const to = slot.getBoundingClientRect()
        const scale = to.width / Math.max(from.width, 1)
        const x = to.left + to.width / 2 - (from.left + from.width / 2)
        const y = to.top + to.height / 2 - (from.top + from.height / 2)
        block.style.setProperty('--fly-x', `${x}px`)
        block.style.setProperty('--fly-y', `${y}px`)
        block.style.setProperty('--fly-scale', String(scale))
        block.style.setProperty('--fly-angle', `${[-8, 11, -12, 7, -5][index]}deg`)
        requestAnimationFrame(() => {
          block.style.removeProperty('transform')
          block.style.removeProperty('transition')
        })
      })
    }

    const onResize = () => requestAnimationFrame(() => {
      setFlightTransforms()
      updateKoiPosition()
    })
    const tickerObserver = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) previous = performance.now()
    })
    if (tickerTrackRef.current) tickerObserver.observe(tickerTrackRef.current)

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('resize', onResize)
    onScroll()
    frame = requestAnimationFrame(animateTicker)
    document.fonts.ready.then(() => { if (active) setFlightTransforms() })
    const transformObserver = new ResizeObserver(onResize)
    if (timelineRef.current) transformObserver.observe(timelineRef.current)
    if (sentenceRef.current) transformObserver.observe(sentenceRef.current)
    const revealObserver = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        timelineRef.current?.classList.add('has-revealed')
        revealObserver.disconnect()
      }
    }, { rootMargin: '0px 0px 300px 0px', threshold: 0 })
    if (timelineRef.current) revealObserver.observe(timelineRef.current)
    updateKoiPosition()

    return () => {
      active = false
      cancelAnimationFrame(frame)
      tickerObserver.disconnect()
      transformObserver.disconnect()
      revealObserver.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (!playing) return
    let frame = 0
    let previous = performance.now()
    const tick = (now: number) => {
      const dt = Math.min((now - previous) / 1000, 0.05)
      previous = now
      playheadTimeRef.current = (playheadTimeRef.current + dt) % 6
      const time = playheadTimeRef.current
      const playhead = playheadRef.current
      if (playhead) {
        playhead.style.left = `${8 + 89.6 * time / 6}%`
        const label = playhead.querySelector('span')
        if (label) label.textContent = `00:${String(Math.floor(time)).padStart(2, '0')}.${String(Math.floor((time % 1) * 100)).padStart(2, '0')}`
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing])

  const setTileBlockRef = (index: number) => (node: HTMLDivElement | null) => {
    tileBlockRefs.current[index] = node
  }
  const setSentenceSlotRef = (index: number) => (node: HTMLSpanElement | null) => {
    sentenceSlotRefs.current[index] = node
  }

  return (
    <main className="landing-page">
      <div className="landing-koi" ref={koiRef} aria-hidden="true">
        <Suspense fallback={null}><KoiFish3D /></Suspense>
        <svg className="landing-koi-fallback" viewBox="0 0 280 140" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <clipPath id="landing-koi-body">
              <path d="M66 70C78 47 112 35 159 40c34 3 57 13 74 28 8 8 8 14 0 22-18 17-44 27-78 29-45 3-77-9-89-32-3-5-3-12 0-17Z" />
            </clipPath>
          </defs>
          <g className="landing-koi-tail">
            <path d="M72 70C53 54 37 37 12 27c10 23 14 34 31 43-19 7-25 23-38 44 31-10 51-25 67-43Z" fill="#f3f1df" stroke="#d7ddc9" strokeWidth="2" />
            <path d="M59 68c-13-9-22-17-35-24M57 75c-12 7-19 15-28 25" fill="none" stroke="#d8decf" strokeWidth="2" strokeLinecap="round" />
          </g>
          <path d="M66 70C78 47 112 35 159 40c34 3 57 13 74 28 8 8 8 14 0 22-18 17-44 27-78 29-45 3-77-9-89-32-3-5-3-12 0-17Z" fill="#f3f1df" stroke="#d7ddc9" strokeWidth="2" />
          <g clipPath="url(#landing-koi-body)">
            <path d="M88 43c9-11 26-15 39-9 12 6 13 19 5 28-8 9-27 12-39 5-11-6-13-15-5-24ZM157 92c9-11 27-14 40-7 12 7 11 19 1 27-11 8-29 9-39 1-9-6-10-14-2-21ZM210 49c10-8 23-8 31 0 8 7 5 18-3 23-10 6-24 4-30-4-5-6-4-14 2-19Z" fill="#d8794d" />
            <path d="M102 57c8 2 17 2 25-2M168 104c8 1 17-1 24-5" fill="none" stroke="#f4b184" strokeWidth="3" strokeLinecap="round" opacity=".8" />
          </g>
          <path d="M126 42c8-13 20-20 31-18-3 12-9 20-19 24M143 116c7 12 18 18 28 18-2-11-8-18-17-22" fill="#ebe9d8" stroke="#d7ddc9" strokeWidth="2" />
          <path d="M218 63c11 1 19 7 23 14-7 5-16 7-25 4" fill="none" stroke="#d8794d" strokeWidth="3" strokeLinecap="round" />
          <circle cx="238" cy="68" r="3.5" fill="#18251c" />
          <circle cx="239" cy="67" r="1" fill="#fff" />
          <path d="M252 79c5 2 8 2 12 0" fill="none" stroke="#9a644b" strokeWidth="2" strokeLinecap="round" />
          <path d="M226 95c-5 5-11 8-18 9M200 52c-3 7-4 13-3 19" fill="none" stroke="#b8bca9" strokeWidth="1.5" strokeLinecap="round" opacity=".8" />
        </svg>
      </div>
      <header className={`landing-nav${compact ? ' is-compact' : ''}`}>
        <div className="landing-nav-left">
          <Link className="landing-brand" to="/" aria-label="NammaDukaan home"><span><img src="/pwa-icon-192.png" alt="" /></span><strong>Namma<span>Dukaan</span></strong></Link>
          <nav aria-label="Main navigation"><a href="#how-it-works">How it works</a><a href="#features">Features</a><a href="#pricing">Pricing</a></nav>
          <a className="landing-more" href="#features" aria-label="Explore features"><span /><span /></a>
        </div>
        <div className="landing-nav-right"><Link className="landing-signin" to="/login">Sign in</Link><Link className="button button-primary landing-nav-cta" to="/signup">Create your shop <ArrowRight size={15} /></Link></div>
      </header>

      <section className="landing-hero">
        <div className="landing-charms" aria-hidden="true">
          <div className="landing-letter-strip">
            {'NammaDukaan'.split('').map((letter, index) => (
              <div
                className={`landing-charm landing-letter-charm landing-letter-${index + 1}`}
                key={`${letter}-${index}`}
                data-charm={`letter-${letter}`}
                aria-hidden="true"
              >
                <span className="landing-letter-chain" />
                <span className="landing-letter-face">{letter}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="landing-hero-copy">
          <div className="landing-eyebrow"><Sparkles size={14} /> A simpler way to run your shop</div>
          <h1><span className="landing-title-desktop">Make billing feel as easy as <em>shopping.</em></span><span className="landing-title-mobile">A better way<br />to run your shop.</span></h1>
          <p className="landing-hero-description">Your products, customer orders, payments, and invoices—together in one calm workspace built for everyday business.</p>
          <div className="landing-hero-actions">
            <Link className="button button-primary" to="/signup">Get started <ArrowRight size={16} /></Link>
            <a className="landing-secondary-cta" href="#how-it-works"><span><ChevronRight size={15} /></span> See how it works</a>
          </div>
          <div className="landing-trust-line"><ShieldCheck size={15} /><span>Your shop’s workspace stays private to your business.</span></div>
        </div>

        <div className="landing-visual" aria-label="Sample NammaDukaan shop overview">
          <div className="landing-orbit landing-orbit-one" />
          <div className="landing-orbit landing-orbit-two" />
          <div className="landing-dashboard-preview">
            <header className="landing-dashboard-header">
              <span className="landing-dashboard-mark"><Store size={17} /></span>
              <span><strong>Shop overview</strong><small>Green Basket · Workspace</small></span>
              <span className="landing-dashboard-status"><i /> Preview</span>
            </header>
            <div className="landing-dashboard-kicker"><strong>YOUR BUSINESS, AT A GLANCE</strong><span>Sample data</span></div>
            <div className="landing-dashboard-metrics">
              <article className="landing-dashboard-metric is-primary"><span>Today’s sales</span><strong>₹12,840</strong><small>↑ 12% from yesterday</small></article>
              <article className="landing-dashboard-metric"><span>Bills created</span><strong>38</strong><small>Across all payments</small></article>
              <article className="landing-dashboard-metric"><span>Orders received</span><strong>06</strong><small>2 ready to review</small></article>
            </div>
            <div className="landing-dashboard-panels">
              <section className="landing-dashboard-chart">
                <header><strong>Sales activity</strong><span>Last 7 days</span></header>
                <div className="landing-dashboard-bars" aria-hidden="true">
                  {[38, 56, 44, 72, 51, 91, 66].map((height, index) => <span className={index === 5 ? 'is-highlighted' : ''} style={{ height: `${height}%` }} key={index} />)}
                </div>
                <div className="landing-dashboard-days" aria-hidden="true"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>
              </section>
              <section className="landing-dashboard-activity">
                <header><strong>Recent activity</strong><span>Today</span></header>
                <div><i className="is-green"><ShoppingBag size={12} /></i><span><strong>Walk-in sale</strong><small>Paid · Cash</small></span><b>₹720</b></div>
                <div><i className="is-amber"><CreditCard size={12} /></i><span><strong>Customer order</strong><small>Paid · UPI</small></span><b>₹1,240</b></div>
                <div><i className="is-blue"><ClipboardList size={12} /></i><span><strong>Invoice created</strong><small>Ready to share</small></span><b>#024</b></div>
              </section>
            </div>
          </div>
        </div>
        <div className="landing-hero-bottom"><span>MADE FOR THE PEOPLE BEHIND THE COUNTER</span><div><span><Check size={13} /> Small shops</span><span><Check size={13} /> Retail & grocery</span><span><Check size={13} /> Cafés & more</span></div></div>
      </section>

      <section className="landing-ticker" aria-label="Businesses using NammaDukaan">
        <p>Made for shops of every kind</p>
        <div className="landing-ticker-mask" ref={tickerTrackRef}><div className="landing-ticker-track">
          {[0, 1].map((clone) => <div className="landing-ticker-list" key={clone} aria-hidden={clone === 1}>{shopKinds.map((kind, index) => <span className={`ticker-wordmark ticker-kind-${index}`} key={kind}>{kind}</span>)}</div>)}
        </div></div>
      </section>

      <section className={`landing-workflow${flightActive ? ' is-flying' : ''}`} ref={timelineRef}>
        <div className="landing-timeline-wrap">
          <div className="landing-timeline-panel">
            <button type="button" className="landing-timeline-pause" onClick={() => setPlaying((value) => !value)} aria-label={playing ? 'Pause order flow preview' : 'Play order flow preview'}>{playing ? <Pause /> : <Play />}</button>
            <div className="landing-timeline-ruler">{['0s', '1s', '2s', '3s', '4s', '5s', '6s'].map((label) => <span key={label}>{label}</span>)}</div>
            {['V1', 'V2'].map((track) => <div className={`landing-timeline-lane lane-${track.toLowerCase()}`} key={track}><span>{track}</span></div>)}
            {workflowTiles.map((tile, index) => <div className={`landing-timeline-clip clip-${index + 1}`} key={tile.label}><div className="landing-flight-block" ref={setTileBlockRef(index)}><div className={`workflow-tile tile-${tile.art}`}><span>{tile.label}</span><strong>{tile.title}</strong><i>{index === 0 ? <PackageCheck /> : index === 1 ? <ClipboardList /> : index === 2 ? <CreditCard /> : index === 3 ? <ShoppingBag /> : <BarChart3 />}</i><small>{index === 0 ? 'In stock · 24 products' : index === 1 ? '3 items · ₹486' : index === 2 ? 'Paid · ₹486.00' : index === 3 ? 'INV-2606-024' : 'Today · +18%'}</small></div></div></div>)}
            <div className="landing-playhead" ref={playheadRef} style={{ left: '43.84%' }}><span>00:02.40</span></div>
          </div>
        </div>
        <div className="landing-statement-wrap">
          <p className="landing-section-kicker">EVERYTHING MOVES TOGETHER</p>
          <h2 className="landing-statement" ref={sentenceRef}>
            <span className="landing-statement-line">Stock <span className="landing-statement-slot" ref={setSentenceSlotRef(0)} /> stays <span className="landing-statement-slot" ref={setSentenceSlotRef(1)} /> ready.</span>
            <span className="landing-statement-line">Orders <span className="landing-statement-slot" ref={setSentenceSlotRef(2)} /> move <span className="landing-statement-slot" ref={setSentenceSlotRef(3)} /> fast.</span>
            <span className="landing-statement-line">Sales <span className="landing-statement-slot" ref={setSentenceSlotRef(4)} /> stay simple.</span>
          </h2>
        </div>
      </section>

      <section className="landing-how section-anchor" id="how-it-works">
        <div className="landing-section-intro"><span className="landing-section-kicker">A BETTER EVERYDAY FLOW</span><h2>From product to payment,<br /><em>without the busywork.</em></h2><p>Keep the counter moving with a workflow that feels natural from the very first bill.</p></div>
        <div className="landing-steps">
          <article><span className="landing-step-number">01</span><div className="landing-step-icon"><PackageCheck size={20} /></div><h3>Add your products</h3><p>Set up your catalog, prices, and availability. Keep it updated as your shop changes.</p></article>
          <article><span className="landing-step-number">02</span><div className="landing-step-icon"><ShoppingBag size={20} /></div><h3>Build the customer’s cart</h3><p>Find products, adjust quantities, review the total, and choose a payment method.</p></article>
          <article><span className="landing-step-number">03</span><div className="landing-step-icon"><CreditCard size={20} /></div><h3>Finish the sale</h3><p>Record the payment, keep the transaction, and generate an invoice when your customer needs one.</p></article>
        </div>
      </section>

      <section className="landing-features section-anchor" id="features">
        <div className="landing-section-intro"><span className="landing-section-kicker">YOUR SHOP, IN ONE PLACE</span><h2>Less juggling.<br /><em>More running your business.</em></h2><p>Useful tools for the everyday details—without making the simple things complicated.</p></div>
        <div className="landing-feature-grid">{features.map(({ icon: Icon, title, text }) => <article key={title}><span><Icon size={19} /></span><h3>{title}</h3><p>{text}</p></article>)}</div>
      </section>

      <section className="landing-pricing section-anchor" id="pricing">
        <div><span className="landing-section-kicker">CLEAR, SIMPLE PRICING</span><h2>Start with your catalog.<br /><em>Activate billing when ready.</em></h2><p>Add and manage products for free. An active subscription is required to create invoices and process sales.</p></div>
        <article className="landing-price-card"><span className="landing-price-label">BILLING ACCESS</span><div><strong>₹299</strong><span>/ 30 days</span></div><p>Manual renewal. No automatic charge.</p><Link className="button button-primary" to="/signup">Create your shop <ArrowRight size={15} /></Link><small><Check size={13} /> Start by setting up your products</small></article>
      </section>

      <section className="landing-final-cta">
        <div className="landing-cta-spark"><Users size={19} /></div>
        <div><span className="landing-section-kicker">READY WHEN YOU ARE</span><h2>Give your shop a smoother way to work.</h2><p>Set up your workspace and make the next sale a little easier.</p></div>
        <Link className="button landing-final-button" to="/signup">Get started <ArrowRight size={16} /></Link>
      </section>

      <footer className="landing-footer"><Link className="landing-brand" to="/"><span><img src="/pwa-icon-192.png" alt="" /></span><strong>Namma<span>Dukaan</span></strong></Link><span>Simple tools for the people who keep business moving.</span><nav><Link to="/terms">Terms</Link><Link to="/privacy-policy">Privacy</Link><Link to="/login">Sign in</Link></nav><small>© 2026 NammaDukaan</small></footer>
    </main>
  )
}
