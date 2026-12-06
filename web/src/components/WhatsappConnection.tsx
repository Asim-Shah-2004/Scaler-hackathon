import { MessageCircle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import { isNative } from '../lib/notify'
import { useApp } from '../state'

export const WHATSAPP_JOIN = 'https://wa.me/14155238886?text=join%20chemical-plenty'

export function WhatsappConnection() {
  const { t } = useApp()
  const [status, setStatus] = useState<{ configured: boolean; connected: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const next = await api.whatsappStatus()
      setStatus(next)
      if (next.connected) setPending(false)
    } catch {
      setStatus(null)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const visible = () => { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange', visible)
    return () => document.removeEventListener('visibilitychange', visible)
  }, [refresh])

  useEffect(() => {
    if (!pending) return
    const timeout = window.setTimeout(() => setPending(false), 600_000)
    const timer = window.setInterval(() => { if (!document.hidden) void refresh() }, 3500)
    return () => {
      window.clearTimeout(timeout)
      window.clearInterval(timer)
    }
  }, [pending, refresh])

  const connect = async () => {
    setBusy(true)
    setFailed(false)
    try {
      if (status?.connected) {
        await api.unlinkWhatsapp()
        await refresh()
      } else {
        const { url } = await api.linkWhatsapp()
        setPending(true)
        if (isNative()) {
          const { Browser } = await import('@capacitor/browser')
          await Browser.open({ url })
        } else {
          window.location.assign(url)
        }
      }
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      {!status?.connected && <a href={WHATSAPP_JOIN} className="btn block ghost" target="_blank" rel="noreferrer"><MessageCircle size={18} />{t.whatsappConnect}</a>}
      {status?.configured && <button type="button" className="btn block ghost" disabled={busy} onClick={() => void connect()}>
        {status.connected ? t.whatsappDisconnect : t.whatsappLinkAccount}
      </button>}
      <div role="status">
        {failed ? t.networkProblem : status?.connected ? t.whatsappConnected : pending ? t.whatsappSendLink : status?.configured ? t.whatsappSandboxHint : t.whatsappSandboxOnly}
      </div>
    </div>
  )
}
