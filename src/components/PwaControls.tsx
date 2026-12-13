import { useEffect, useState } from 'react'
import { Check, Download, RefreshCw, WifiOff, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export default function PwaControls() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(false)
  const [offline, setOffline] = useState(!navigator.onLine)
  const [iosInstallHelp, setIosInstallHelp] = useState(false)
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault()
      setInstallEvent(event as BeforeInstallPromptEvent)
    }
    const handleInstalled = () => {
      setInstalled(true)
      setInstallEvent(null)
    }
    const handleOnline = () => setOffline(false)
    const handleOffline = () => setOffline(true)

    window.addEventListener('beforeinstallprompt', handleInstallPrompt)
    window.addEventListener('appinstalled', handleInstalled)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt)
      window.removeEventListener('appinstalled', handleInstalled)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  async function install() {
    if (!installEvent) {
      setIosInstallHelp(true)
      return
    }
    await installEvent.prompt()
    const choice = await installEvent.userChoice
    if (choice.outcome === 'accepted') setInstalled(true)
    setInstallEvent(null)
  }

  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent)
  const canShowInstall = !installed && (Boolean(installEvent) || isIos)
  if (!offline && !needRefresh && !canShowInstall && !iosInstallHelp) return null

  return (
    <div className="pwa-controls" aria-live="polite">
      {offline && <div className="pwa-notice pwa-offline"><WifiOff size={16} /><span><strong>You’re offline.</strong> Business data and payments need an internet connection.</span></div>}
      {canShowInstall && <div className="pwa-notice pwa-install"><span className="pwa-app-mark"><Download size={15} /></span><span><strong>Install Ledgerly</strong><small>Add billing to your home screen or desktop.</small></span><button className="button button-primary pwa-action" onClick={install}><Download size={14} /> Install</button></div>}
      {needRefresh && <div className="pwa-notice pwa-update"><RefreshCw size={16} /><span><strong>Update ready.</strong> Reload to use the latest version.</span><button className="button button-primary pwa-action" onClick={() => void updateServiceWorker(true)}>Update</button></div>}
      {iosInstallHelp && <div className="pwa-help-backdrop" role="presentation" onClick={() => setIosInstallHelp(false)}><section className="pwa-help-card" role="dialog" aria-modal="true" aria-labelledby="pwa-help-title" onClick={(event) => event.stopPropagation()}><button className="icon-button pwa-help-close" onClick={() => setIosInstallHelp(false)} aria-label="Close"><X size={17} /></button><span className="pwa-app-mark"><Download size={17} /></span><h2 id="pwa-help-title">Add Ledgerly to your Home Screen</h2><p>In Safari, tap <strong>Share</strong>, then choose <strong>Add to Home Screen</strong>. Open Ledgerly from the new icon to use it like an app.</p><button className="button button-primary" onClick={() => setIosInstallHelp(false)}><Check size={15} /> Got it</button></section></div>}
    </div>
  )
}
