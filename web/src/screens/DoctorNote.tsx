import { FileText, MessageCircle, RefreshCw, Stethoscope } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { BodyMap, markPoint, regionLabel } from '../components/BodyMap'
import { PageHead, TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import type { BodyMark, DoctorNote as Note } from '../lib/types'
import { useApp } from '../state'
import { ClinicNoteSharing } from '../components/ClinicNoteSharing'
import '../styles/benefits.css'

export function DoctorNote() {
  const { t, language } = useApp()
  const [note, setNote] = useState<Note | null>()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string>()
  const [marks, setMarks] = useState<BodyMark[]>([])
  const bodyBox = useRef<HTMLDivElement>(null)
  async function write() {
    setBusy(true)
    setStatus(undefined)
    try { setNote((await api.writeDoctorNote()).note) }
    catch { setStatus(t.networkProblem) }
    finally { setBusy(false) }
  }
  useEffect(() => { api.bodyMarks().then(setMarks).catch(() => undefined) }, [])
  useEffect(() => {
    api.doctorNote().then(({ note }) => note ? setNote(note) : void write()).catch(() => setStatus(t.networkProblem))
  }, [])
  async function build(noteToRender: Note) {
    const { buildDoctorNotePdf } = await import('../lib/doctorNotePdf')
    return buildDoctorNotePdf(noteToRender, marks, t, language, bodyBox.current?.querySelector<HTMLCanvasElement>('[data-model-ready="true"] canvas') ?? undefined)
  }
  async function prepareSharePdf() {
    if (!note) return
    const pdf = await build(note)
    await api.saveDoctorNotePdf(note.created_at, pdf.output('blob'))
  }
  const [sending, setSending] = useState(false)
  async function send() {
    if (sending) return
    setSending(true)
    setStatus(t.statusThinking)
    try {
      await prepareSharePdf()
      await api.sendToWhatsapp('doctor_note')
      setStatus(t.whatsappSubmitted)
    } catch { setStatus(t.whatsappSendFailed) }
    finally { setSending(false) }
  }
  async function pdf() {
    if (!note) return
    try {
      const { saveBrief } = await import('../lib/briefPdf')
      await saveBrief(await build(note))
    } catch { setStatus(t.networkProblem) }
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
      {marks.length > 0 && <section className="rx-body"><h3>Where it hurts</h3>
        <div ref={bodyBox} className="rx-body-map"><BodyMap point={null} back={markPoint(marks[0]).z < 0} t={t} marks={marks.slice(0, 6)} still /></div>
        <ul>{marks.slice(0, 6).map(mark => <li key={mark.id}>{regionLabel(t, mark.region)}{mark.note ? ': ' + mark.note : ''}</li>)}</ul>
      </section>}
      {block('History', note.history)}
      {block('Medicines', note.medications)}
      {note.cycle && <section><h3>Cycle</h3><p>{note.cycle}</p></section>}
      {block('Reports', note.reports)}
      {block("Patient's questions", note.questions)}
      {note.her_words && <blockquote translate="yes">“{note.her_words}”</blockquote>}
    </article>}
    {note && !busy && <div className="doctor-actions">
      <button type="button" className="btn" disabled={sending} onClick={() => void send()}><MessageCircle size={18} />{t.sendToWhatsapp}</button>
      <button type="button" className="btn ghost" onClick={() => void pdf()}><FileText size={18} />{t.downloadPdf}</button>
      <button type="button" className="btn ghost" onClick={() => void write()}><RefreshCw size={18} />{t.doctorNoteRewrite}</button>
    </div>}
    {note && !busy && <ClinicNoteSharing key={note.created_at} note={note} preparePdf={prepareSharePdf} />}
    {status && <p role="status" className="muted">{status}</p>}
    <p className="benefits-note">{t.doctorNoteHint}</p>
  </div>
}
