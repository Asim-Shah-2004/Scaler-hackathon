import { MessageCircle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import { isNative } from '../lib/notify'
import { useApp } from '../state'

export const WHATSAPP_JOIN = 'https://wa.me/14155238886?text=join%20chemical-plenty'

export function WhatsappConnection() {
  const { t } = useApp()
  const [status, setStatus] = useState<{ configured: boolean; connected: boolean; pending?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [joined, setJoined] = useState(false)
  const [failed, setFailed] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const next = await api.whatsappStatus()
      setStatus(next)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const visible = () => { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('focus', visible)
    return () => { document.removeEventListener('visibilitychange', visible); window.removeEventListener('focus', visible) }
  }, [refresh])

  useEffect(() => {
    if (!status?.pending) return
    const timer = window.setInterval(() => { if (!document.hidden) void refresh() }, 3500)
    return () => {
      window.clearInterval(timer)
    }
  }, [status?.pending, refresh])

  const connect = async () => {
    setBusy(true)
    setFailed(false)
    try {
      if (status?.connected) {
        await api.unlinkWhatsapp()
        await refresh()
      } else {
        const { url } = await api.linkWhatsapp()
        setStatus(current => current ? { ...current, pending: true } : current)
        if (isNative()) {
          const { Browser } = await import('@capacitor/browser')
          await Browser.open({ url })
        } else {
          const link = document.createElement('a')
          link.href = url
          link.target = '_blank'
          link.rel = 'noreferrer'
          link.click()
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
      {!status?.connected && <a href={WHATSAPP_JOIN} onClick={() => setJoined(true)} className="btn block ghost" target="_blank" rel="noreferrer"><MessageCircle size={18} />{t.whatsappConnect}</a>}
      {status?.configured && <button type="button" className="btn block ghost" disabled={busy} onClick={() => void connect()}>
        {status.connected ? t.whatsappDisconnect : t.whatsappLinkAccount}
      </button>}
      {(status?.pending || failed) && <button className="link" type="button" onClick={() => void refresh()}>{t.whatsappCheckStatus}</button>}
      <div role="status">
        {failed ? t.networkProblem : status?.connected ? t.whatsappConnected : status?.pending ? t.whatsappWaiting : status?.configured ? t.whatsappSandboxHint : joined ? t.whatsappJoinCheck : t.whatsappSandboxOnly}
      </div>
    </div>
  )
}
