import { FileText, MessageCircle, RefreshCw, Stethoscope } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PageHead, TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import type { DoctorNote as Note } from '../lib/types'
import { useApp } from '../state'
import '../styles/benefits.css'

export function DoctorNote() {
  const { t, language } = useApp()
  const [note, setNote] = useState<Note | null>()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string>()
  async function write() {
    setBusy(true)
    setStatus(undefined)
    try { setNote((await api.writeDoctorNote()).note) }
    catch { setStatus(t.networkProblem) }
    finally { setBusy(false) }
  }
  useEffect(() => {
    api.doctorNote().then(({ note }) => note ? setNote(note) : void write()).catch(() => setStatus(t.networkProblem))
  }, [])
  async function send() {
    setStatus(t.statusThinking)
    try { await api.sendToWhatsapp('doctor_note'); setStatus(t.sentToWhatsapp) }
    catch { setStatus(t.whatsappSendFailed) }
  }
  async function pdf() {
    if (!note) return
    const { downloadBrief } = await import('../lib/briefPdf')
    const sections = [
      { id: 'main', heading: 'Main problem', lines: [note.chief_complaint] },
      { id: 'history', heading: 'History', lines: note.history },
      { id: 'flags', heading: 'Warning signs', lines: note.red_flags },
      { id: 'meds', heading: 'Medicines', lines: note.medications },
      { id: 'cycle', heading: 'Cycle', lines: note.cycle ? [note.cycle] : [] },
      { id: 'reports', heading: 'Reports', lines: note.reports },
      { id: 'questions', heading: 'Her questions', lines: note.questions },
    ].filter(section => section.lines.length)
    await downloadBrief('Patient note for the doctor', new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(), t.briefFooter, sections)
  }
  const block = (title: string, lines: string[]) => lines.length > 0 && <section><h3>{title}</h3><ul>{lines.map(line => <li key={line}>{line}</li>)}</ul></section>
  return <div className="page doctor-note">
    <TopBar />
    <PageHead eyebrow={t.doctorNoteEyebrow} title={t.doctorNoteTitle} />
    {(busy || note === undefined) && <p role="status" className="muted">{t.doctorNoteWriting}</p>}
    {note && !busy && <article className="rx-paper private" lang="en" translate="no">
      <header><Stethoscope size={20} /><span>Clinical summary</span><small>{new Date(note.created_at).toLocaleDateString('en-IN')}</small></header>
      <p className="rx-main">{note.chief_complaint}</p>
      {note.red_flags.length > 0 && <section className="rx-flags"><h3>Warning signs</h3><ul>{note.red_flags.map(line => <li key={line}>{line}</li>)}</ul></section>}
      {block('History', note.history)}
      {block('Medicines', note.medications)}
      {note.cycle && <section><h3>Cycle</h3><p>{note.cycle}</p></section>}
      {block('Reports', note.reports)}
      {block('Her questions', note.questions)}
      {note.her_words && <blockquote translate="yes">“{note.her_words}”</blockquote>}
    </article>}
    {note && !busy && <div className="doctor-actions">
      <button type="button" className="btn" onClick={() => void send()}><MessageCircle size={18} />{t.sendToWhatsapp}</button>
      <button type="button" className="btn ghost" onClick={() => void pdf()}><FileText size={18} />{t.downloadPdf}</button>
      <button type="button" className="btn ghost" onClick={() => void write()}><RefreshCw size={18} />{t.doctorNoteRewrite}</button>
    </div>}
    {status && <p role="status" className="muted">{status}</p>}
    <p className="benefits-note">{t.doctorNoteHint}</p>
  </div>
}
