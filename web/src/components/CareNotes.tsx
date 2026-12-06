import { Camera, ExternalLink } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { shrink } from '../lib/image'
import type { BodyMark, CareNote, Measurement } from '../lib/types'
import { useApp } from '../state'
import { regionLabel } from './BodyMap'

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

export function DocumentReview({ onSaved }: { onSaved: (note: CareNote) => void }) {
  const { t, language, home } = useApp()
  const [kind, setKind] = useState<DocumentKind>('report')
  const [photo, setPhoto] = useState('')
  const [reading, setReading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [measurements, setMeasurements] = useState<Measurement[]>([])
  const [visit, setVisit] = useState('')
  const [attachment, setAttachment] = useState<Blob>()
  const draft = useNoteDraft(kind, onSaved)
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo) }, [photo])

  const read = async (file: File) => {
    setPhoto(URL.createObjectURL(file))
    draft.change('')
    setMeasurements([])
    setAttachment(undefined)
    setReading(true)
    setFailed(false)
    try {
      const prepared = await shrink(file)
      const result = await api.photo(prepared, language, true)
      const bounded = prepared.size <= 600_000 ? prepared : await shrink(file, 1200, 0.66)
      if (bounded.size <= 600_000 && ['image/jpeg', 'image/png'].includes(bounded.type)) setAttachment(bounded)
      if (result.kind === 'prescription' || result.kind === 'bill' || result.kind === 'report') {
        setKind(result.kind)
        draft.change(result.text)
        setMeasurements((result.measurements ?? []).filter(row => row.name && row.value))
      } else {
        setFailed(true)
      }
    } catch {
      setFailed(true)
    } finally {
      setReading(false)
    }
  }

  return (
    <section className="workspace-card">
      <h2>{t.careDocuments}</h2>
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
      {photo && <img className="workspace-photo" src={photo} alt={t.photoShared} />}
      {(reading || failed) && <div role="status">{reading ? t.statusThinking : t.photoFailed}</div>}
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
      <label className="workspace-field nodrag nowheel">
        {t.careReviewText}
        <textarea rows={4} value={draft.text} disabled={reading} maxLength={2000} onChange={(event) => draft.change(event.target.value)} />
      </label>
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
    </section>
  )
}

export function ResearchPanel({ onSaved, notes }: { onSaved: (note: CareNote) => void; notes: CareNote[] }) {
  const { t } = useApp()
  const draft = useNoteDraft('question', onSaved)
  const [selected, setSelected] = useState(0)
  const [topic, setTopic] = useState<'fibroids' | 'anaemia' | 'pcos'>('fibroids')
  const topics = {
    fibroids: { name: t.careFibroidTopic, match: /fibroid|फाइब्रॉइड/i, sources: [
      { name: 'MedlinePlus', text: t.careFibroidSourceOne, url: 'https://medlineplus.gov/uterinefibroids.html' },
      { name: 'NICHD', text: t.careFibroidSourceTwo, url: 'https://www.nichd.nih.gov/health/topics/uterine/conditioninfo/how-diagnosed' },
    ] },
    anaemia: { name: t.careAnaemiaTopic, match: /an[ae]emia|hemoglobin|haemoglobin|एनीमिया/i, sources: [
      { name: 'WHO', text: t.careAnaemiaSource, url: 'https://www.who.int/health-topics/anaemia' },
    ] },
    pcos: { name: t.carePcosTopic, match: /pcos|pcod|polycystic|पीसीओएस/i, sources: [
      { name: 'WHO', text: t.carePcosSource, url: 'https://www.who.int/news-room/fact-sheets/detail/polycystic-ovary-syndrome' },
    ] },
  }
  const { sources, match } = topics[topic]
  const passage = notes.find((note) => note.kind === 'report' && match.test(note.text))
  const source = sources[selected]

  return (
    <section className="workspace-card">
      <h2>{t.careResearch}</h2>
      <label className="workspace-field nodrag">
        {t.careResearchTopic}
        <select value={topic} onChange={event => { setTopic(event.target.value as typeof topic); setSelected(0) }}>
          {Object.entries(topics).map(([id, entry]) => <option value={id} key={id}>{entry.name}</option>)}
        </select>
      </label>
      {passage && <section className="workspace-evidence"><strong>{t.careReport}</strong><p>{passage.text}</p></section>}
      <div className="workspace-actions nodrag" role="group" aria-label={t.careSources}>
        {sources.map((entry, index) => (
          <button key={entry.name} className="chip" aria-pressed={selected === index} onClick={() => setSelected(index)}>{entry.name}</button>
        ))}
      </div>
      <section className="workspace-evidence" aria-live="polite">
        <p>{source.text}</p>
        <a className="nodrag" href={source.url} target="_blank" rel="noreferrer"><ExternalLink size={15} /> {t.careReadSource}</a>
      </section>
      <label className="workspace-field nodrag nowheel">
        {t.careVisitQuestion}
        <textarea rows={3} maxLength={500} value={draft.text} onChange={(event) => draft.change(event.target.value)} />
      </label>
      <button className="btn block nodrag" disabled={!draft.text.trim() || draft.busy || draft.status === 'saved'} onClick={() => void draft.save()}>{t.careSaveQuestion}</button>
      <div className="workspace-status" role="status">
        {draft.status === 'saved' ? t.saved : draft.status === 'error' ? t.networkProblem : ''}
      </div>
    </section>
  )
}

export function CareSummary({ notes, marks }: { notes: CareNote[]; marks: BodyMark[] }) {
  const { t, language, profile, toast } = useApp()
  const [edited, setEdited] = useState<string | null>(null)
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })
  const labels = { prescription: t.carePrescription, report: t.careReport, bill: t.careBill, question: t.careVisitQuestion }
  const lines = [
    ...marks.map((mark) => ({ time: mark.created_at, text: regionLabel(t, mark.region) })),
    ...notes.map((note) => ({ time: note.created_at, text: `${labels[note.kind]} — ${note.text}` })),
  ].sort((a, b) => b.time.localeCompare(a.time))
  const latest = lines.map((line) => `${date.format(new Date(line.time))} — ${line.text}`).join('\n\n')
  const value = edited ?? latest

  return (
    <section className="workspace-card">
      <h2>{t.careSummary}</h2>
      {!latest && <p>{t.careSummaryEmpty}</p>}
      {!!latest && !profile?.discreet && (
        <>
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
          {edited !== null && <button className="btn ghost nodrag" onClick={() => setEdited(null)}>{t.careSummaryReset}</button>}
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
