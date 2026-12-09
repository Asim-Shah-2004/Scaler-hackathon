import { Mic, MicOff, Phone } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type Vapi from '@vapi-ai/web'
import { api } from '../lib/api'
import { useVoiceSession } from '../lib/voiceSession'
import { useApp } from '../state'
import { Orb } from './Orb'
import { Sheet } from './Sheet'

type Status = 'ready' | 'connecting' | 'connected' | 'failed'

export function VapiCall() {
  const { config, refresh, t, profile } = useApp()
  const { end: endVoice } = useVoiceSession()
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<Status>('ready')
  const [muted, setMuted] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const client = useRef<Vapi | null>(null)
  const sequence = useRef(0)
  const deadline = useRef(0)
  const active = useRef(false)

  const stop = (failed = false, close = false) => {
    sequence.current += 1
    window.clearTimeout(deadline.current)
    const previous = client.current
    client.current = null
    if (previous) {
      previous.removeAllListeners()
      previous.stop()
    }
    if (active.current) void refresh().catch(() => undefined)
    active.current = false
    setElapsed(0)
    setMuted(false)
    setStatus(failed ? 'failed' : 'ready')
    if (close) setOpen(false)
  }

  useEffect(() => () => {
    sequence.current += 1
    window.clearTimeout(deadline.current)
    client.current?.removeAllListeners()
    client.current?.stop()
    client.current = null
  }, [])

  useEffect(() => {
    if (status !== 'connected') return
    const started = Date.now()
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [status])

  const key = config?.vapi_public_key
  const assistant = config?.vapi_assistant_id
  if ((!config?.vapi_enabled && !key) || !assistant || profile?.role !== 'patient') return null

  const start = async () => {
    const attempt = ++sequence.current
    setStatus('connecting')
    endVoice()
    deadline.current = window.setTimeout(() => {
      if (attempt === sequence.current) stop(true)
    }, 20_000)
    try {
      const [{ default: VapiClient }, session] = await Promise.all([import('@vapi-ai/web'), api.vapiGrant()])
      if (attempt !== sequence.current) return
      const token = session.vapi_token || key
      if (!token) throw new Error('Missing call token')
      const call = new VapiClient(token)
      client.current = call
      call.on('call-start', () => {
        if (attempt !== sequence.current) return
        window.clearTimeout(deadline.current)
        active.current = true
        setStatus('connected')
        deadline.current = window.setTimeout(() => stop(), 300_000)
      })
      call.on('call-end', () => { if (attempt === sequence.current) stop() })
      call.on('error', () => { if (attempt === sequence.current) stop(true) })
      const variableValues = { language: session.language, ...(session.grant ? { grant: session.grant } : {}) }
      await call.start(assistant, { variableValues })
      if (attempt !== sequence.current) call.stop()
    } catch {
      if (attempt === sequence.current) stop(true)
    }
  }

  const phone = config?.vapi_phone_number
  return <>
    <button className="icon-btn" type="button" onClick={() => setOpen(true)} aria-label={t.vapiCall}>
      <Phone size={20} />
    </button>
    <Sheet open={open} onClose={() => stop(false, true)} label={t.vapiCall}>
      <div className="stack center">
        <div style={{ marginInline: 'auto' }}><Orb size={92} /></div>
        <h2 className="title">{t.vapiCall}</h2>
        <p role="status">
          {status === 'ready' ? t.vapiCallPrivacy : status === 'connecting' ? t.vapiConnecting
            : status === 'failed' ? t.vapiFailed : t.vapiConnected}
        </p>
        {status === 'connected' && <p>{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}</p>}
        {status === 'ready' || status === 'failed' ? <>
          <button className="btn block" type="button" onClick={() => void start()}>{t.vapiCall}</button>
          {phone && /^\+[1-9]\d{9,14}$/.test(phone) && <a className="btn ghost block" href={'tel:' + phone}>{t.vapiPhone}</a>}
        </> : <>
          {status === 'connected' && <button className="btn soft block" type="button" aria-pressed={muted} onClick={() => {
            client.current?.setMuted(!muted)
            setMuted(!muted)
          }}>{muted ? <MicOff size={18} /> : <Mic size={18} />}{muted ? t.vapiUnmute : t.vapiMute}</button>}
          <button className="btn ghost block" type="button" onClick={() => stop(false, true)}>{t.endConversation}</button>
        </>}
      </div>
    </Sheet>
  </>
}
