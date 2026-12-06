import { Camera, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { shrink } from '../lib/image'
import type { BodyMark, CareNote, LessonTopic, Measurement } from '../lib/types'
import { useApp } from '../state'
import { regionLabel } from './BodyMap'
import { reportLesson } from './Lessons'

type DocumentKind = Exclude<CareNote['kind'], 'question'>

function useNoteDraft(kind: CareNote['kind'], onSaved: (note: CareNote) => void) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<'saved' | 'error' | null>(null)
  const request = useRef<string | null>(null)
  const change = (value: string) => {
    request.current = null
    setText(value)
    setStatus(null)
  }
  const save = async (extra: { visit_id?: string; measurements?: Measurement[] } = {}, image?: Blob) => {
    if (busy || !text.trim() || status === 'saved') return
    const id = request.current ??= crypto.randomUUID()
    setBusy(true)
    try {
      let note = await api.saveCareNote({ id, kind, text: text.trim(), ...extra })
      if (image && !note.has_source) note = await api.attachCareSource(note.id, image)
      onSaved(note)
      if (request.current === id) setStatus('saved')
    } catch {
      if (request.current === id) setStatus('error')
    } finally {
      setBusy(false)
    }
  }
  return { text, change, save, busy, status }
}

export function DocumentReview({ onSaved, openLesson }: { onSaved: (note: CareNote) => void; openLesson: (topic: LessonTopic) => void }) {
  const { t, language, home } = useApp()
  const [kind, setKind] = useState<DocumentKind>('report')
  const [photo, setPhoto] = useState('')
  const [stage, setStage] = useState<'preparing' | 'reading' | 'review' | null>(null)
  const [photoZoom, setPhotoZoom] = useState(100)
  const reading = stage === 'preparing' || stage === 'reading'
  const [failed, setFailed] = useState(false)
  const [measurements, setMeasurements] = useState<Measurement[]>([])
  const [visit, setVisit] = useState('')
  const [attachment, setAttachment] = useState<Blob>()
  const reviewHeading = useRef<HTMLHeadingElement>(null)
  const draft = useNoteDraft(kind, onSaved)
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo) }, [photo])
  useEffect(() => {
    if (stage !== 'review') return
    reviewHeading.current?.focus({ preventScroll: true })
    reviewHeading.current?.scrollIntoView({ block: 'nearest' })
  }, [stage])

  const read = async (file: File) => {
    setPhoto(URL.createObjectURL(file))
    setPhotoZoom(100)
    draft.change('')
    setMeasurements([])
    setAttachment(undefined)
    setStage('preparing')
    setFailed(false)
    try {
      const prepared = await shrink(file)
      setStage('reading')
      const result = await api.photo(prepared, language, true)
      const bounded = prepared.size <= 600_000 ? prepared : await shrink(file, 1200, 0.66)
      if (bounded.size <= 600_000 && ['image/jpeg', 'image/png'].includes(bounded.type)) setAttachment(bounded)
      if (result.kind === 'prescription' || result.kind === 'bill' || result.kind === 'report') {
        setKind(result.kind)
        draft.change(result.text)
        setMeasurements((result.measurements ?? []).filter(row => row.name && row.value))
        setStage('review')
      } else {
        setStage(null)
        setFailed(true)
      }
    } catch {
      setFailed(true)
      setStage(null)
    }
  }
  const topic = reportLesson(draft.text)

  return (
    <section className="document-studio">
      <ol className="document-steps" aria-label={t.documentStepsTitle}>
        <li aria-current={!photo ? 'step' : undefined}>{t.documentStepPhoto}</li>
        <li aria-current={photo && draft.status !== 'saved' ? 'step' : undefined}>{t.documentStepReview}</li>
        <li aria-current={draft.status === 'saved' ? 'step' : undefined}>{t.documentStepSave}</li>
      </ol>
      <div className="document-source">
      <label className="btn block nodrag">
        <Camera size={18} /> {t.photoButton}
        <input className="workspace-file" type="file" accept="image/*" disabled={reading || draft.busy}
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void read(file)
            event.target.value = ''
          }}
        />
      </label>
      {photo && <figure className="document-figure">
        <figcaption>{t.documentPreview}
          <div className="workspace-actions">
            <button className="icon-btn" disabled={photoZoom === 100} onClick={() => setPhotoZoom(scale => scale - 25)} aria-label={t.zoomOut}><ZoomOut size={19} /></button>
            <button className="icon-btn" disabled={photoZoom === 225} onClick={() => setPhotoZoom(scale => scale + 25)} aria-label={t.zoomIn}><ZoomIn size={19} /></button>
          </div>
        </figcaption>
        <div className="document-image-window"><img src={photo} alt={t.documentPreview} style={{ width: photoZoom + '%' }} /></div>
        {reading && <span className="document-scan" aria-hidden />}
      </figure>}
      <div className="document-status" role="status">
        {stage === 'preparing' ? t.documentPreparing : stage === 'reading' ? t.documentReading : stage === 'review' ? t.documentReady : failed ? t.photoFailed : ''}
      </div>
      </div>
      <div className={`document-draft${stage === 'review' ? ' document-ready' : ''}`} aria-busy={reading}>
      <h2 ref={reviewHeading} tabIndex={-1}>{t.careReviewText}</h2>
      {reading && <div className="document-skeleton" aria-hidden><span /><span /><span /></div>}
      <label className="workspace-field nodrag">
        {t.careDocumentType}
        <select value={kind} disabled={draft.busy} onChange={(event) => {
          setKind(event.target.value as DocumentKind)
          draft.change(draft.text)
        }}>
          <option value="report">{t.careReport}</option>
          <option value="prescription">{t.carePrescription}</option>
          <option value="bill">{t.careBill}</option>
        </select>
      </label>
      <textarea aria-label={t.careReviewText} rows={5} value={draft.text} disabled={reading || draft.busy} maxLength={2000} onChange={(event) => draft.change(event.target.value)} />
      {kind === 'report' && measurements.length > 0 && (
        <div className="workspace-measurements nodrag nowheel" aria-label={t.careReviewMeasurements}>
          <strong>{t.careReviewMeasurements}</strong>
          {measurements.map((row, index) => (
            <div className="workspace-measurement" key={index}>
              {(['name', 'value', 'unit'] as const).map(field => (
                <label className="workspace-field" key={field}>
                  {{ name: t.careMeasurementName, value: t.careMeasurementValue, unit: t.careMeasurementUnit }[field]}
                  <input value={row[field]} maxLength={{ name: 90, value: 32, unit: 24 }[field]} disabled={draft.busy} onChange={event => {
                    const value = event.target.value
                    draft.change(draft.text)
                    setMeasurements(rows => rows.map((item, i) => i === index ? { ...item, [field]: value } : item))
                  }} />
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
      {!!home?.appointments.length && (
        <label className="workspace-field nodrag">
          {t.careLinkVisit}
          <select value={visit} disabled={draft.busy} onChange={event => { setVisit(event.target.value); draft.change(draft.text) }}>
            <option value="">{t.careNoVisit}</option>
            {home.appointments.map(item => <option value={item.id} key={item.id}>{item.facility_name} · {item.slot.replace('T', ' ')}</option>)}
          </select>
        </label>
      )}
      {photo && !reading && !attachment && <small>{t.careSourceUnavailable}</small>}
      <button className="btn block nodrag" disabled={!draft.text.trim() || reading || draft.busy || draft.status === 'saved'} onClick={() => void draft.save({
        ...(visit ? { visit_id: visit } : {}),
        measurements: kind === 'report' ? measurements.filter(row => row.name.trim() && row.value.trim()) : [],
      }, attachment)}>
        {draft.busy ? t.statusThinking : t.careConfirmNote}
      </button>
      <div className="workspace-status" role="status">
        {draft.status === 'saved' ? t.saved : draft.status === 'error' ? t.networkProblem : ''}
      </div>
      {topic && draft.status === 'saved' && <button className="btn ghost" type="button" onClick={() => openLesson(topic)}>{t.careResearch}</button>}
      </div>
    </section>
  )
}

export function CareSummary({ notes, marks }: { notes: CareNote[]; marks: BodyMark[] }) {
  const { t, language, profile, toast } = useApp()
  const [edited, setEdited] = useState<string | null>(null)
  const [excluded, setExcluded] = useState<string[]>([])
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })
  const labels = { prescription: t.carePrescription, report: t.careReport, bill: t.careBill, question: t.careVisitQuestion }
  const lines = [
    ...marks.map((mark) => ({ id: mark.id, time: mark.created_at, text: regionLabel(t, mark.region) })),
    ...notes.map((note) => ({ id: note.id, time: note.created_at, text: `${labels[note.kind]} — ${note.text}` })),
  ].sort((a, b) => b.time.localeCompare(a.time))
  const latest = lines.filter(line => !excluded.includes(line.id)).map((line) => `${date.format(new Date(line.time))} — ${line.text}`).join('\n\n')
  const value = edited ?? latest

  return (
    <section className="workspace-card">
      <h2>{t.careSummary}</h2>
      {!lines.length && <p>{t.careSummaryEmpty}</p>}
      {!!lines.length && !profile?.discreet && (
        <>
          <p>{t.summarySharePreview}</p>
          {edited === null && <details className="summary-items nodrag nowheel">
            <summary>{t.summaryChooseItems}</summary>
            {lines.map(line => <label key={line.id}>
              <input type="checkbox" checked={!excluded.includes(line.id)} onChange={event => {
                setExcluded(previous => event.target.checked ? previous.filter(id => id !== line.id) : [...previous, line.id])
              }} />
              <span>{line.text}</span>
            </label>)}
          </details>}
          <label className="workspace-field nodrag nowheel">
            {t.careSummaryEdit}
            <textarea rows={8} value={value} onChange={(event) => setEdited(event.target.value)} />
          </label>
          <button className="btn block nodrag" disabled={!value.trim()} onClick={() => {
            void navigator.clipboard.writeText(value).then(() => toast(t.copied)).catch(() => toast(t.networkProblem))
          }}>{t.careSummaryCopy}</button>
          {typeof navigator.share === 'function' && <button className="btn ghost nodrag" disabled={!value.trim()} onClick={() => {
            void navigator.share({ title: t.careSummary, text: value }).catch(() => undefined)
          }}>{t.careSummaryShare}</button>}
          {(edited !== null || excluded.length > 0) && <button className="btn ghost nodrag" onClick={() => { setEdited(null); setExcluded([]) }}>{t.careSummaryReset}</button>}
        </>
      )}
    </section>
  )
}

export function CareHistoryEntry({ note }: { note: CareNote }) {
  const { t, refresh } = useApp()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState(t.careFollowUp)
  const [day, setDay] = useState('')
  const [time, setTime] = useState('')
  const [status, setStatus] = useState<'idle' | 'busy' | 'saved' | 'error'>('idle')
  return <div className="workspace-evidence workspace-note">
    <p>{note.text}</p>
    <button className="btn sm ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{t.careAddFollowUp}</button>
    {open && <form className="workspace-field" onSubmit={event => {
      event.preventDefault()
      setStatus('busy')
      void api.careFollowUp(note.id, { title, day, time }).then(() => {
        setStatus('saved')
        void refresh().catch(() => undefined)
      }).catch(() => setStatus('error'))
    }}>
      <label className="workspace-field">{t.careFollowUp}<input maxLength={120} required value={title} onChange={event => setTitle(event.target.value)} /></label>
      <div className="workspace-provider-compare">
        <label className="workspace-field">{t.careReminderDate}<input type="date" required value={day} onChange={event => setDay(event.target.value)} /></label>
        <label className="workspace-field">{t.careReminderTime}<input type="time" required value={time} onChange={event => setTime(event.target.value)} /></label>
      </div>
      <button className="btn sm" disabled={status === 'busy' || status === 'saved'}>{t.titleReminder}</button>
      <span role="status">{status === 'saved' ? t.saved : status === 'error' ? t.careUseFutureDate : ''}</span>
    </form>}
  </div>
}
