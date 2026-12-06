import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { CareNote, Measurement } from '../lib/types'
import { useApp } from '../state'

function measurementKey(row: Measurement) {
  return row.name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim() + '\u0000' + row.unit.trim()
}

function uniqueRows(rows: Measurement[]) {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const key = measurementKey(row)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return rows.filter(row => counts.get(measurementKey(row)) === 1)
}

export function comparableMeasurements(earlier: Measurement[], later: Measurement[]) {
  const right = new Map(uniqueRows(later).map(row => [measurementKey(row), row]))
  return uniqueRows(earlier).flatMap(row => {
    const match = right.get(measurementKey(row))
    return match ? [{ first: row, second: match }] : []
  })
}

function OriginalSource({ note }: { note: CareNote }) {
  const { t } = useApp()
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!open) return
    const abort = new AbortController()
    let handle = ''
    setFailed(false)
    void api.careSource(note.id, abort.signal).then(blob => {
      if (abort.signal.aborted) return
      handle = URL.createObjectURL(blob)
      setSource(handle)
    }).catch(() => { if (!abort.signal.aborted) setFailed(true) })
    return () => {
      abort.abort()
      if (handle) URL.revokeObjectURL(handle)
      setSource('')
    }
  }, [note.id, open])

  return (
    <div>
      <button className="btn sm ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{t.careOriginalPhoto}</button>
      {source && <img className="workspace-original" src={source} alt={t.careOriginalPhoto} />}
      {open && !source && <small role="status">{failed ? t.networkProblem : t.statusThinking}</small>}
    </div>
  )
}

export function ReportComparison({ notes }: { notes: CareNote[] }) {
  const { t, language } = useApp()
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const reports = notes.filter(note => note.kind === 'report')
  const older = reports.find(note => note.id === first) ?? reports[1]
  const newer = reports.find(note => note.id === second) ?? reports[0]
  const format = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })
  const label = (note: CareNote) => `${format.format(new Date(note.created_at))} · ${note.text.slice(0, 62)}`
  const rows = comparableMeasurements(older?.measurements ?? [], newer?.measurements ?? [])
  if (reports.length < 2 || !older || !newer) return null

  return (
    <section className="workspace-card" aria-label={t.careCompareReports}>
      <h2>{t.careCompareReports}</h2>
      <div className="workspace-provider-compare">
        <label className="workspace-field">{t.careEarlierReport}
          <select value={older.id} onChange={event => setFirst(event.target.value)}>
            {reports.filter(note => note.id !== newer.id).map(note => <option value={note.id} key={note.id}>{label(note)}</option>)}
          </select>
        </label>
        <label className="workspace-field">{t.careLaterReport}
          <select value={newer.id} onChange={event => setSecond(event.target.value)}>
            {reports.filter(note => note.id !== older.id).map(note => <option value={note.id} key={note.id}>{label(note)}</option>)}
          </select>
        </label>
      </div>
      <div className="workspace-provider-compare">
        {older.has_source && <OriginalSource key={older.id} note={older} />}
        {newer.has_source && <OriginalSource key={newer.id} note={newer} />}
      </div>
      {!rows.length && <p>{t.careNoMatchingMeasurements}</p>}
      {rows.map(({ first: a, second: b }) => (
        <details key={measurementKey(a)} className="workspace-evidence">
          <summary><strong>{a.name}</strong> · {a.value} → {b.value} {a.unit}</summary>
          <div className="workspace-provider-compare">
            {[a, b].map((item, index) => <p key={index}>{item.source || `${item.name}: ${item.value} ${item.unit}`}</p>)}
          </div>
        </details>
      ))}
      <small>{t.careComparisonNote}</small>
    </section>
  )
}
