import { Download, FileText, MessageCircle, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { fmt } from '../lib/i18n'
import { patientSections, whatsappNumber, type BriefSection } from '../lib/patientBrief'
import type { BodyMark, CareNote, Home } from '../lib/types'
import { useApp } from '../state'
import { openWhatsApp } from "./WhatsappConnection"
import { Sheet } from './Sheet'

export function PatientBrief({ provider, draft, onClose }: { provider: { name: string; phone?: string }; draft?: string; onClose: () => void }) {
  const { t, language } = useApp()
  const [record, setRecord] = useState<{ data: Home; notes: CareNote[]; marks: BodyMark[] }>()
  const [fail, setFail] = useState(false)
  const [writing, setWriting] = useState(false)
  const [included, setIncluded] = useState(draft === undefined ? ['identity'] : [])
  const [edited, setEdited] = useState<string>()
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setFail(false)
    Promise.all([api.home(), api.careNotes(), api.bodyMarks()])
      .then(([data, notes, marks]) => { if (active) setRecord({ data, notes, marks }) })
      .catch(() => { if (active) setFail(true) })
    return () => { active = false }
  }, [retry])
  const sections = useMemo(() => record ? patientSections(record.data, record.notes, record.marks, t) : [], [record, t])
  const selected = sections.filter(item => included.includes(item.id))
  const phone = provider.phone && whatsappNumber(provider.phone)
  const greeting = fmt(t.briefMessage, { name: provider.name })
  const generated = [greeting, ...selected.map(section => section.heading + '\n' + section.lines.join('\n'))].join('\n\n').slice(0, 1800)
  const message = edited ?? (draft === undefined ? generated : [draft || greeting, ...selected.map(section => section.heading + '\n' + section.lines.join('\n'))].join('\n\n').slice(0, 1800))
  const periodCount = record?.data.periods.length ?? 0
  const chart = record?.data.periods.slice(0, 6).reverse().flatMap(item => item.pain == null ? [] : [{ day: item.start_date, pain: item.pain }]) ?? []
  const personal = !provider.phone
  const include = personal ? sections : selected

  async function save() {
    setWriting(true)
    try {
      const { downloadBrief } = await import('../lib/briefPdf')
      const context: BriefSection[] = personal ? [] : [{ id: 'recipient', heading: t.briefRecipient, lines: [provider.name] }]
      await downloadBrief(t.briefTitle, new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(), t.briefFooter, [...context, ...include])
    } catch { setFail(true) }
    finally { setWriting(false) }
  }
  return <Sheet open onClose={onClose} label={t.briefTitle}>
    <article className="patient-brief private">
      <header><span><FileText size={22} /></span><button type="button" className="icon-btn" aria-label={t.back} onClick={onClose}><X size={20} /></button></header>
      <h2>{t.briefTitle}</h2>
      {!personal && <p>{provider.name}</p>}
      {!record && !fail && <p role="status">{t.statusThinking}</p>}
      {fail && <p role="alert">{t.networkProblem} <button type="button" className="link" onClick={() => setRetry(value => value + 1)}>{t.retry}</button></p>}
      {record && <>
        {personal && <div className="brief-counts">
          <div><strong>{record.notes.length}</strong>{t.savedDocuments}</div>
          <div><strong>{record.marks.length}</strong>{t.bodyMap}</div>
          {!!periodCount && record.data.profile.gender !== 'male' && <div><strong>{periodCount}</strong>{t.toolCycle}</div>}
        </div>}
        {personal && chart.length > 0 && record.data.profile.gender !== 'male' && <div className="brief-chart">
          <strong>{t.briefPainTrend}</strong>
          <div>{chart.map(bar => <span key={bar.day} aria-label={bar.day + ' ' + bar.pain + '/10'} title={bar.day + ' · ' + bar.pain + '/10'} style={{ height: Math.max(3, bar.pain * 8) }}>{bar.pain}</span>)}</div>
        </div>}
        {!personal && <p className="brief-hint">{t.briefConsent}</p>}
        <div className="brief-sections">
          {sections.map(section => personal ? <details key={section.id}>
            <summary>{section.heading}</summary>
            <ul>{section.lines.map((line, index) => <li key={index}>{line}</li>)}</ul>
          </details> : <label key={section.id}>
            <input type="checkbox" checked={included.includes(section.id)} onChange={event => {
              setEdited(undefined)
              setIncluded(current => event.target.checked ? [...current, section.id] : current.filter(id => id !== section.id))
            }} />
            <span>{section.heading} <small>{section.lines.length}</small></span>
          </label>)}
        </div>
        {!personal && <label className="workspace-field">{t.briefReviewMessage}
          <textarea rows={6} value={message} maxLength={1800} onChange={event => setEdited(event.target.value)} />
        </label>}
        <div className="brief-actions">
          <button type="button" className="btn soft" disabled={writing || !include.length} onClick={() => void save()}><Download size={17} />{t.briefDownload}</button>
          {phone && <button type="button" className="btn" title={provider.phone}
            onClick={() => void openWhatsApp('https://wa.me/' + phone + '?text=' + encodeURIComponent(message)).catch(() => setFail(true))}>
            <MessageCircle size={17} />{t.briefWhatsApp}
          </button>}
        </div>
        {!personal && <small>{t.briefAttachHint}</small>}
      </>}
    </article>
  </Sheet>
}
