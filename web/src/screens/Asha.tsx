import { LogOut, Mic, Square } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Wordmark } from '../components/Brand'
import { Orb } from '../components/Orb'
import { api } from '../lib/api'
import { ago } from '../lib/format'
import { haptic } from '../lib/haptics'
import { VoiceRecorder } from '../lib/recorder'
import type { AshaVisit } from '../lib/types'
import { useApp } from '../state'

const TONE = { high: 'clay', medium: 'sand', low: '' } as const

export function Asha() {
  const { t, profile, signOut, language, toast } = useApp()
  const [visits, setVisits] = useState<AshaVisit[]>([])
  const [draft, setDraft] = useState('')
  const [recording, setRecording] = useState(false)
  const [busy, setBusy] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [submitFailed, setSubmitFailed] = useState(false)
  const [latest, setLatest] = useState<AshaVisit | null>(null)
  const recorder = useRef(new VoiceRecorder())

  const load = useCallback(() => api.ashaVisits().then(setVisits).catch(() => undefined), [])
  useEffect(() => {
    void load()
    const current = recorder.current
    return () => current.close()
  }, [load])

  const dictate = async () => {
    if (recording) return recorder.current.stop('speech')
    if (!recorder.current.supported) return toast(t.micMissing)
    setRecording(true)
    try {
      const { blob, spoke } = await recorder.current.record({ silenceMs: 1600, noSpeechMs: 8000, maxMs: 60000 })
      setRecording(false)
      if (!spoke) return
      setBusy(true)
      const { text } = await api.transcribe(blob, language)
      setDraft((current) => `${current} ${text}`.trim())
    } catch {
      toast(t.micBlocked)
    } finally {
      setRecording(false)
      setBusy(false)
    }
  }

  const save = async () => {
    if (!draft.trim() || !reviewing || busy) return
    setSubmitFailed(false)
    setBusy(true)
    try {
      const visit = await api.recordVisit(draft.trim(), language)
      haptic.success()
      setLatest(visit)
      setDraft('')
      setReviewing(false)
      toast(t.ashaSaved)
      void load()
    } catch {
      haptic.warning()
      setSubmitFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const risk = (level: AshaVisit['risk']) => ({ high: t.riskHigh, medium: t.riskMedium, low: t.riskLow })[level]

  return (
    <div className="page">
      <div className="topbar">
        <span className="grow">
          <Wordmark />
        </span>
        <button className="icon-btn" onClick={signOut} aria-label={t.signOut}>
          <LogOut size={19} />
        </button>
      </div>
      <div className="eyebrow" style={{ marginTop: 22 }}>{t.ashaEyebrow}</div>
      <div className="display" style={{ marginTop: 6 }}>{profile?.name || t.ashaTitle}</div>

      <div className="card meadow asha-record" style={{ marginTop: 20 }}>
        <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
          <Orb size={54} speaking={recording} />
          <div className="grow">
            <div className="title" style={{ fontSize: 19 }}>{reviewing ? t.ashaReview : t.ashaPrompt}</div>
            <p className="small" style={{ marginTop: 4 }}>{t.ashaHint}</p>
          </div>
        </div>
        <textarea
          className="asha-text"
          readOnly={reviewing || busy}
          value={draft}
          rows={4}
          onChange={(event) => setDraft(event.target.value)}
          aria-label={t.ashaPrompt}
        />
        <div className="row" style={{ gap: 10, marginTop: 12 }}>
          {reviewing && <button type="button" className="btn ghost" disabled={busy} onClick={() => { setReviewing(false); setSubmitFailed(false) }}>{t.edit}</button>}
          {!reviewing && <button
            className={`round ${recording ? 'clay' : 'sage'}`}
            onClick={dictate}
            aria-label={t.ashaPrompt}
            aria-pressed={recording}
          >
            {recording ? <Square size={18} fill="#fff" /> : <Mic size={22} />}
          </button>}
          <button className="btn grow" disabled={busy || recording || !draft.trim()} onClick={() => reviewing ? void save() : setReviewing(true)}>
            {busy ? <span className="spinner" /> : reviewing ? t.ashaSave : t.ashaReview}
          </button>
        </div>
      </div>

      {submitFailed && <p role="alert" className="notice">{t.ashaDraftKept}</p>}
      {latest && (
        <div className={`card ${TONE[latest.risk]}`} style={{ marginTop: 14 }}>
          <div className="row">
            <span className="strong grow">{latest.name}</span>
            <span className={`pill-tag ${TONE[latest.risk]}`}>{risk(latest.risk)}</span>
          </div>
          <p className="body" style={{ marginTop: 8 }}>{latest.reply || latest.summary}</p>
          <small>{t.ashaSaved}</small>
        </div>
      )}

      <div className="section">
        <div className="eyebrow" style={{ marginBottom: 10 }}>{t.ashaRecent}</div>
        <div className="card" style={{ padding: '4px 18px' }}>
          {visits.length === 0 && <div className="empty">{t.ashaEmpty}</div>}
          {visits.map((visit) => (
            <div key={visit.id} className="list-row">
              <span className={`dot risk-${visit.risk}`} />
              <div className="grow">
                <div className="strong">
                  {visit.name}
                  {visit.village ? ` · ${visit.village}` : ''}
                </div>
                <div className="small">{visit.summary}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className={`pill-tag ${TONE[visit.risk]}`}>{risk(visit.risk)}</span>
                <div className="tiny" style={{ marginTop: 4 }}>{ago(visit.created_at, language)}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
