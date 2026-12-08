import { Check, Clock3, Ellipsis, Link2, RefreshCw, Unlink } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import { isNative } from '../lib/notify'
import { useApp } from '../state'
import { Sheet } from './Sheet'

export const WHATSAPP_JOIN = 'https://wa.me/14155238886?text=join%20chemical-plenty'
const WHATSAPP_CHAT = 'https://wa.me/14155238886'

export function WhatsAppIcon({ size = 22 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M20.7 11.9a8.65 8.65 0 0 1-12.8 7.6l-4.6 1.2 1.24-4.46a8.65 8.65 0 1 1 16.16-4.34Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    <path d="M8.2 7.45c-.27 0-.6.09-.83.35-.38.42-.86 1.09-.72 2.16.23 1.76 2.25 4.36 4.64 5.5 1.56.74 2.44.82 3.24.46.57-.26 1.08-.94 1.18-1.38.07-.35.04-.58-.15-.69-.17-.1-1.57-.78-1.86-.89-.3-.12-.44-.09-.63.17-.23.3-.55.75-.71.77-.16.02-.37-.05-.63-.19-1.19-.63-2.12-1.43-2.56-2.5-.05-.1-.1-.25.04-.38.22-.24.46-.5.56-.76.08-.21.04-.36-.09-.61l-.72-1.63c-.12-.27-.42-.38-.76-.38Z" fill="currentColor" />
  </svg>
}

export async function openWhatsApp(url: string) {
  if (isNative()) {
    const { Browser } = await import('@capacitor/browser')
    await Browser.open({ url })
    return
  }
  window.location.assign(url)
}

export function WhatsappConnection({ profileShortcut = false }: { profileShortcut?: boolean }) {
  const { t, toast } = useApp()
  const [status, setStatus] = useState<Awaited<ReturnType<typeof api.whatsappStatus>>>()
  const [setup, setSetup] = useState(false)
  const [manage, setManage] = useState(false)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    const latest = await api.whatsappStatus()
    setStatus(latest)
    if (latest.connected) setSetup(false)
    return latest
  }, [])

  useEffect(() => {
    const visible = () => { if (!document.hidden) void refresh().catch(() => undefined) }
    visible()
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('focus', visible)
    return () => {
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('focus', visible)
    }
  }, [refresh])

  useEffect(() => {
    if (!status?.pending && !setup) return
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh().catch(() => undefined)
    }, 3000)
    return () => window.clearInterval(timer)
  }, [status?.pending, setup, refresh])

  async function handle() {
    if (status?.connected) {
      await openWhatsApp(WHATSAPP_CHAT)
      return
    }
    if (busy) return
    setBusy(true)
    try {
      const latest = await refresh()
      if (latest.connected) await openWhatsApp(WHATSAPP_CHAT)
      else setSetup(true)
    } catch { toast(t.networkProblem) }
    finally { setBusy(false) }
  }

  async function link() {
    setBusy(true)
    try {
      const { url } = await api.linkWhatsapp()
      setStatus(current => current ? { ...current, pending: true } : current)
      await openWhatsApp(url)
    } catch {
      const latest = await refresh().catch(() => undefined)
      if (latest?.connected) await openWhatsApp(WHATSAPP_CHAT)
      else toast(t.networkProblem)
    } finally { setBusy(false) }
  }

  async function disconnect() {
    setBusy(true)
    try {
      await api.unlinkWhatsapp()
      await refresh()
      setManage(false)
    } catch { toast(t.networkProblem) }
    finally { setBusy(false) }
  }

  const label = status?.connected ? t.whatsappConnected : t.whatsappConnect
  const shortcut = <button type="button" className="icon-btn whatsapp-shortcut" aria-label={label} title={label} disabled={busy} onClick={() => void handle()}>
      <span className="whatsapp-mark"><WhatsAppIcon />{status?.connected ? <Check size={12} className="whatsapp-state" />
        : status?.pending ? <Clock3 size={12} className="whatsapp-state" /> : null}</span>
    </button>
  return <>
    {profileShortcut ? <div className="profile-whatsapp-row">
      {shortcut}
      <button type="button" className="icon-btn" aria-label={status?.connected ? t.whatsappDisconnect : t.whatsappConnect}
        disabled={busy} onClick={() => status?.connected ? setManage(true) : void handle()}><Ellipsis size={20} /></button>
    </div> : shortcut}
    <Sheet open={manage} onClose={() => setManage(false)} label={t.whatsappDisconnect}>
      <button className="btn soft" type="button" disabled={busy} onClick={() => void disconnect()}>
        <Unlink size={18} />{t.whatsappDisconnect}
      </button>
    </Sheet>
    <Sheet open={setup} onClose={() => setSetup(false)} label={t.whatsappConnect}>
      <div className="whatsapp-setup">
        <div className="row"><WhatsAppIcon size={28} /><h2 className="subtitle" translate="no">WhatsApp</h2></div>
        <button type="button" className="btn soft" onClick={() => void openWhatsApp(WHATSAPP_JOIN)}>
          <WhatsAppIcon size={18} />{t.whatsappJoin}
        </button>
        {status?.configured && !status.pending && <button type="button" className="btn" disabled={busy} onClick={() => void link()}>
          <Link2 size={18} />{t.whatsappLinkAccount}
        </button>}
        {status?.pending && <button type="button" className="icon-btn" aria-label={t.whatsappCheckStatus} onClick={() => void refresh().catch(() => toast(t.networkProblem))}>
          <RefreshCw size={18} />
        </button>}
      </div>
    </Sheet>
  </>
}
