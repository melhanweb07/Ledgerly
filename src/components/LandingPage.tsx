import {
  ArrowRight, BarChart3, Check, ChevronRight, ClipboardList,
  CreditCard, PackageCheck, Pause, Play, ShieldCheck, ShoppingBag,
  Sparkles, Store, Users,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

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
    const charms = Array.from(document.querySelectorAll<HTMLElement>('.landing-charm'))
    const baseAngles = charms.map(() => -3)
    const angles = charms.map(() => 0)
    const velocities = charms.map(() => 0)
    const targets = charms.map(() => 0)
    let pointerInsideHero = false
    let pointer = { x: 0, y: 0 }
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

    const onResize = () => requestAnimationFrame(setFlightTransforms)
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
        <div><span className="landing-section-kicker">CLEAR, SIMPLE PRICING</span><h2>Choose a plan for your catalog.<br /><em>Activate billing when ready.</em></h2><p>Choose the product limit that fits your shop. Every plan includes 30 days of billing access with manual renewal.</p></div>
        <div className="landing-plan-grid">
          <article className="landing-price-card">
            <span className="landing-price-label">UP TO 50 PRODUCTS</span>
            <div><strong>₹299</strong><span>/ month</span></div>
            <p>For shops getting started with digital billing.</p>
            <ul>
              <li><Check size={14} /> Add and manage up to 50 products</li>
              <li><Check size={14} /> Create invoices and record sales</li>
              <li><Check size={14} /> Billing activates after payment verification</li>
            </ul>
            <Link className="button button-primary" to="/signup">Create your shop <ArrowRight size={15} /></Link>
            <small>No automatic renewal. Renew manually every 30 days.</small>
          </article>
          <article className="landing-price-card landing-price-card-expanded">
            <span className="landing-price-label">UP TO 70 PRODUCTS</span>
            <div><strong>₹370</strong><span>/ month</span></div>
            <p>For a larger catalog with room to grow.</p>
            <ul>
              <li><Check size={14} /> Add and manage up to 70 products</li>
              <li><Check size={14} /> Create invoices and record sales</li>
              <li><Check size={14} /> 20 extra product slots for ₹71 more</li>
            </ul>
            <Link className="button button-primary" to="/signup">Create your shop <ArrowRight size={15} /></Link>
            <small>No automatic renewal. Renew manually every 30 days.</small>
          </article>
          <article className="landing-price-card">
            <span className="landing-price-label">ENTERPRISE · 71–130 PRODUCTS</span>
            <div><strong>₹530</strong><span>/ month</span></div>
            <p>For supermarkets, malls, and larger shops.</p>
            <ul>
              <li><Check size={14} /> Add and manage up to 130 products</li>
              <li><Check size={14} /> Create invoices and record sales</li>
              <li><Check size={14} /> 60 extra product slots over the ₹370 plan</li>
            </ul>
            <Link className="button button-primary" to="/signup">Create your shop <ArrowRight size={15} /></Link>
            <small>No automatic renewal. Renew manually every 30 days.</small>
          </article>
        </div>
        <p className="landing-pricing-note">Set up your product catalog before subscribing. An active plan is required to create invoices and record sales.</p>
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
