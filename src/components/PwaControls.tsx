import { useEffect, useRef, useState } from 'react'
import { Check, Download, RefreshCw, WifiOff, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useLanguage } from '../i18n/LanguageContext'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

const INSTALL_STATE_EVENT = 'ledgerly:pwa-install-state'
const INSTALL_REQUEST_EVENT = 'ledgerly:pwa-install-request'
let installPromptAvailable = false

export default function PwaControls() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const installEventRef = useRef<BeforeInstallPromptEvent | null>(null)
  const [offline, setOffline] = useState(!navigator.onLine)
  const [installHelp, setInstallHelp] = useState(false)
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const isAndroid = /android/i.test(navigator.userAgent)
  const helpInstructions = isIos
    ? <>In Safari, tap <strong>Share</strong>, then choose <strong>Add to Home Screen</strong>. On iPhone or iPad, open NammaDukaan from the new icon.</>
    : isAndroid
      ? <>In Chrome, tap <strong>⋮</strong>, then choose <strong>Install app</strong> or <strong>Add to Home screen</strong>. If you do not see that option, update Chrome and reload NammaDukaan.</>
      : <>Open your browser menu and choose <strong>Install app</strong> or <strong>Create shortcut</strong> to add NammaDukaan.</>
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault()
      installEventRef.current = event as BeforeInstallPromptEvent
      installPromptAvailable = true
      setInstallEvent(event as BeforeInstallPromptEvent)
    }
    const handleInstalled = () => {
      installEventRef.current = null
      installPromptAvailable = false
      setInstallEvent(null)
      setInstallHelp(false)
      window.dispatchEvent(new CustomEvent(INSTALL_STATE_EVENT, { detail: { available: false } }))
    }
    const handleOnline = () => setOffline(false)
    const handleOffline = () => setOffline(true)
    const handleInstallRequest = () => { void install() }

    window.addEventListener('beforeinstallprompt', handleInstallPrompt)
    window.addEventListener('appinstalled', handleInstalled)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener(INSTALL_REQUEST_EVENT, handleInstallRequest)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt)
      window.removeEventListener('appinstalled', handleInstalled)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener(INSTALL_REQUEST_EVENT, handleInstallRequest)
    }
  }, [])

  useEffect(() => {
    installPromptAvailable = Boolean(installEvent)
    window.dispatchEvent(new CustomEvent(INSTALL_STATE_EVENT, { detail: { available: Boolean(installEvent) } }))
  }, [installEvent])

  async function install() {
    const promptEvent = installEventRef.current
    if (!promptEvent) {
      setInstallHelp(true)
      return
    }
    try {
      await promptEvent.prompt()
      await promptEvent.userChoice
      installEventRef.current = null
      installPromptAvailable = false
      setInstallEvent(null)
    } catch {
      installEventRef.current = null
      installPromptAvailable = false
      setInstallEvent(null)
      setInstallHelp(true)
    }
  }

  if (!offline && !needRefresh && !installHelp) return null

  return (
    <div className="pwa-controls" aria-live="polite">
      {offline && <div className="pwa-notice pwa-offline"><WifiOff size={16} /><span><strong>You’re offline.</strong> Business data and payments need an internet connection.</span></div>}
      {needRefresh && <div className="pwa-notice pwa-update"><RefreshCw size={16} /><span><strong>Update ready.</strong> Reload to use the latest version.</span><button className="button button-primary pwa-action" onClick={() => void updateServiceWorker(true)}>Update</button></div>}
      {installHelp && <div className="pwa-help-backdrop" role="presentation" onClick={() => setInstallHelp(false)}><section className="pwa-help-card" role="dialog" aria-modal="true" aria-labelledby="pwa-help-title" onClick={(event) => event.stopPropagation()}><button className="icon-button pwa-help-close" onClick={() => setInstallHelp(false)} aria-label="Close"><X size={17} /></button><span className="pwa-app-mark"><Download size={17} /></span><h2 id="pwa-help-title">Add NammaDukaan to your Home Screen</h2><p>{helpInstructions}</p><button className="button button-primary" onClick={() => setInstallHelp(false)}><Check size={15} /> Got it</button></section></div>}
    </div>
  )
}

export function PwaInstallButton() {
  const { t } = useLanguage()
  const [available, setAvailable] = useState(installPromptAvailable)
  const [installed, setInstalled] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches
      || ('standalone' in navigator && navigator.standalone === true),
  )
  const canShowManualInstructions = /android|iphone|ipad|ipod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

  useEffect(() => {
    const handleInstallState = (event: Event) => {
      const stateEvent = event as CustomEvent<{ available: boolean }>
      setAvailable(stateEvent.detail.available)
    }
    const handleInstalled = () => setInstalled(true)
    window.addEventListener(INSTALL_STATE_EVENT, handleInstallState)
    window.addEventListener('appinstalled', handleInstalled)
    return () => {
      window.removeEventListener(INSTALL_STATE_EVENT, handleInstallState)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [])

  if (installed || (!available && !canShowManualInstructions)) return null

  return <button className="footer-install-button" type="button" onClick={() => window.dispatchEvent(new Event(INSTALL_REQUEST_EVENT))}>
    <Download size={12} /> {t('Install NammaDukaan')}
  </button>
}
