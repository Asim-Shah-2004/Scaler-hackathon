import { FileUp, ScanLine, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { locale, time, when } from '../lib/format'
import { reminderTitle, specialty } from '../lib/labels'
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

export function DocumentReview({ onSaved, openLesson, initialKind = 'report' }: {
  onSaved: (note: CareNote) => void
  openLesson?: (topic: LessonTopic) => void
  initialKind?: DocumentKind
}) {
  const { t, language, home } = useApp()
  const [kind, setKind] = useState<DocumentKind>(initialKind)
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
      <div className="document-source">
      <label className={photo ? 'btn ghost document-replace' : 'document-upload'}>
        {!photo && <span className="document-upload-icon"><ScanLine size={32} /></span>}
        {!photo && <span className="document-upload-caption">{t.reportUploadHint}</span>}
        <span className={photo ? 'row' : 'btn'}><FileUp size={18} />{photo ? t.reportReplacePhoto : t.reportChoosePhoto}</span>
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
        {stage === 'preparing' ? t.documentPreparing : stage === 'reading' ? t.documentReading : stage === 'review' && photo ? t.documentReady : failed ? t.photoFailed : ''}
      </div>
      </div>
      {!photo && <button className="btn ghost" onClick={() => setStage('review')}>{t.reportWriteNote}</button>}
      {(stage === 'review' || failed) && <div className={`document-draft${stage === 'review' ? ' document-ready' : ''}`} aria-busy={reading}>
      <h2 ref={reviewHeading} tabIndex={-1}>{t.careReviewText}</h2>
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
      {topic && openLesson && draft.status === 'saved' && <button className="btn ghost" type="button" onClick={() => openLesson(topic)}>{t.careResearch}</button>}
      </div>}
    </section>
  )
}

export function CareSummary({ notes, marks, onDocuments }: { notes: CareNote[]; marks: BodyMark[]; onDocuments: () => void }) {
  const { t, language, profile, home, toast, go, toggleDiscreet } = useApp()
  const [question, setQuestion] = useState('')
  const [edited, setEdited] = useState<string | null>(null)
  const [excluded, setExcluded] = useState<string[]>([])
  const [review, setReview] = useState(false)
  const preview = useRef<HTMLTextAreaElement>(null)
  const date = new Intl.DateTimeFormat(locale(language), { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })
  const labels = { prescription: t.carePrescription, report: t.careReport, bill: t.careBill, question: t.careVisitQuestion }
  const groups = [
    { title: t.toolCycle, items: (home?.periods ?? []).slice(0, 4).map(period => ({ id: period.id, text: [period.start_date, period.end_date, period.flow && t.flow + ' ' + period.flow, period.pain != null && `${t.pain} ${period.pain}/10`].filter(Boolean).join(' · ') })) },
    { title: t.toolVisits, items: (home?.appointments ?? []).filter(visit => visit.status !== 'cancelled').slice(0, 4).map(visit => ({ id: visit.id, text: [when(visit.slot, language), specialty(t, visit.specialty), visit.facility_name].filter(Boolean).join(' · ') })) },
    { title: t.toolReminders, items: (home?.reminders ?? []).slice(0, 5).map(reminder => ({ id: reminder.id, text: [reminderTitle(t, reminder), ...reminder.times.map(value => time(value, language))].join(' · ') })) },
    { title: t.firstTaskReport, items: notes.slice(0, 8).map(note => ({ id: note.id, text: `${labels[note.kind]} · ${note.text}` })) },
    { title: t.featureBodyLabel, items: marks.slice(0, 5).map(mark => ({ id: mark.id, text: `${date.format(new Date(mark.created_at))} · ${regionLabel(t, mark.region)}` })) },
  ].filter(group => group.items.length > 0)
  const selected = groups.flatMap(group => {
    const items = group.items.filter(item => !excluded.includes(item.id))
    return items.length ? [group.title, ...items.map(item => `• ${item.text}`), ''] : []
  })
  const content = edited ?? [
    ...(question.trim() ? [t.summaryQuestion, question.trim(), ''] : []),
    ...selected,
  ].join('\n').trim()
  const canShare = Boolean(content.trim())

  async function copy() {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(content)
      else {
        preview.current?.select()
        if (!document.execCommand('copy')) throw new Error()
      }
      toast(t.copied)
    } catch {
      preview.current?.focus()
      preview.current?.select()
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'sakhi-visit-summary.txt'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return <section className="visit-summary">
    <div className="summary-intro"><h2>{t.summaryForVisit}</h2><p>{t.summaryWhy}</p></div>
    {profile?.discreet ? <button className="btn" onClick={toggleDiscreet}>{t.showDetails}</button> : <>
      <label className="workspace-field">{t.summaryQuestion}<textarea rows={3} value={question} maxLength={2200}
        placeholder={t.summaryQuestionHint} onChange={event => { setQuestion(event.target.value); setEdited(null) }} /></label>
      {groups.length ? <div className="summary-groups">{groups.map(group => <details key={group.title}>
        <summary>{group.title}<span>{group.items.filter(item => !excluded.includes(item.id)).length} / {group.items.length}</span></summary>
        {group.items.map(item => <label key={item.id}><input type="checkbox" checked={!excluded.includes(item.id)} onChange={event => {
          setExcluded(previous => event.target.checked ? previous.filter(id => id !== item.id) : [...previous, item.id])
          setEdited(null)
        }} /><span>{item.text}</span></label>)}
      </details>)}</div> : <div className="summary-empty">
        <p>{t.summaryNoRecords}</p><div className="row"><button className="btn sm soft" onClick={onDocuments}>{t.firstTaskReport}</button>
          <button className="btn sm ghost" onClick={() => go('cycle')}>{t.toolCycle}</button></div>
      </div>}
      <button className="btn" disabled={!canShare} onClick={() => setReview(value => !value)} aria-expanded={review}>{t.summaryPreview}</button>
      {review && <section className="summary-preview">
        <label className="workspace-field">{t.careSummaryEdit}<textarea ref={preview} rows={8} value={content} onChange={event => setEdited(event.target.value)} /></label>
        <div className="workspace-actions">
          <button type="button" className="btn sm" disabled={!canShare} onClick={() => void copy()}>{t.careSummaryCopy}</button>
          <button type="button" className="btn sm soft" disabled={!canShare} onClick={download}>{t.summaryDownload}</button>
          {typeof navigator.share === 'function' && <button className="btn sm ghost" disabled={!canShare} onClick={() => {
            void navigator.share({ title: t.summaryForVisit, text: content }).catch(() => undefined)
          }}>{t.careSummaryShare}</button>}
        </div>
      </section>}
    </>}
  </section>
}
export function CareHistoryEntry({ note, onUpdated }: { note: CareNote; onUpdated?: (note: CareNote) => void }) {
  const { t, refresh, toast, open: openOverlay } = useApp()
  const [editing, setEditing] = useState<string>()
  const [savingEdit, setSavingEdit] = useState(false)
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState<string>()
  const [sourceError, setSourceError] = useState(false)
  useEffect(() => () => { if (source) URL.revokeObjectURL(source) }, [source])
  async function viewSource() {
    if (source) { setSource(undefined); return }
    try {
      setSourceError(false)
      setSource(URL.createObjectURL(await api.careSource(note.id)))
    } catch { setSourceError(true) }
  }
  const [title, setTitle] = useState(t.careFollowUp)
  const [day, setDay] = useState('')
  const [time, setTime] = useState('')
  const [status, setStatus] = useState<'idle' | 'busy' | 'saved' | 'error'>('idle')
  return <div className="workspace-evidence workspace-note">
    {editing === undefined ? <p>{note.text}</p> : <form className="workspace-field" onSubmit={event => {
      event.preventDefault()
      if (!editing.trim() || savingEdit) return
      setSavingEdit(true)
      void api.updateCareNote(note, editing.trim()).then(updated => {
        onUpdated?.(updated)
        setEditing(undefined)
      }).catch(() => toast(t.networkProblem)).finally(() => setSavingEdit(false))
    }}>
      <textarea aria-label={t.careReviewText} maxLength={2000} rows={4} value={editing}
        onChange={event => setEditing(event.target.value)} disabled={savingEdit} />
      <div className="row">
        <button type="submit" className="btn sm" disabled={savingEdit || !editing.trim()}>{t.careConfirmNote}</button>
        <button type="button" className="btn ghost sm" disabled={savingEdit} onClick={() => setEditing(undefined)}>{t.cancelVisit}</button>
      </div>
    </form>}
    {onUpdated && editing === undefined && <button className="btn ghost sm" type="button" onClick={() => setEditing(note.text)}>{t.careReviewText}</button>}
    {note.has_source && <button type="button" className="btn ghost sm" aria-expanded={Boolean(source)} onClick={() => void viewSource()}>{t.documentPreview}</button>}
    {source && <img className="profile-document-image" src={source} alt={t.documentPreview} />}
    {sourceError && <small role="alert">{t.careSourceUnavailable}</small>}
    <button type="button" className="btn ghost sm" onClick={() => openOverlay({ kind: 'voice', seed: `${t.reviewDocumentSeed} ${note.text.slice(0, 800)}` })}>{t.openDocumentVoice}</button>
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
