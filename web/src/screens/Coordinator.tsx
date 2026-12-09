import { CheckCheck, LogOut, Mic, Phone, PlayCircle, RefreshCw, Square } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Wordmark } from '../components/Brand'
import { Sheet } from '../components/Sheet'
import { api } from '../lib/api'
import { ago, when } from '../lib/format'
import { eventTitle, priority, readable, reminderTitle, specialty, taskKind, taskTitle } from '../lib/labels'
import { VoiceRecorder } from '../lib/recorder'
import type { Home, Task } from '../lib/types'
import { useApp } from '../state'

const PRIORITY: Record<Task['priority'], string> = {
  critical: 'var(--clay)',
  high: '#d98a4b',
  medium: 'var(--sun)',
  low: 'var(--leaf)',
}
const FILTERS = ['open', 'in_progress', 'done', 'all'] as const
type Filter = (typeof FILTERS)[number]

function patientName(task: Task): string {
  return task.patient.name && task.patient.name !== 'Unnamed' ? task.patient.name : task.patient.phone_masked
}

function TaskDetail({ task, onChange }: { task: Task; onChange: () => void }) {
  const { t, toast, language, config } = useApp()
  const languageName = config?.languages.find((l) => l.code === task.patient.language)?.native
  const date = (iso: string) => when(iso, language)
  const [patient, setPatient] = useState<(Home & { profile: { phone_full: string } }) | null>(null)
  const [note, setNote] = useState('')
  const [recording, setRecording] = useState(false)
  const [changing, setChanging] = useState(false)
  const [failed, setFailed] = useState(false)
  const recorder = useRef(new VoiceRecorder())

  useEffect(() => {
    api.patient(task.user_id).then(setPatient).catch(() => setPatient(null))
    const current = recorder.current
    return () => current.close()
  }, [task.user_id])

  const update = async (patch: { status?: string; note?: string }) => {
    setChanging(true)
    setFailed(false)
    try {
      await api.updateTask(task.id, patch)
      toast(t.saved)
      onChange()
    } catch {
      setFailed(true)
    } finally {
      setChanging(false)
    }
  }

  const dictate = async () => {
    if (recording) return recorder.current.stop('speech')
    setRecording(true)
    try {
      const { blob, spoke } = await recorder.current.record({ silenceMs: 1400, noSpeechMs: 8000 })
      if (spoke) setNote((await api.transcribe(blob, language)).text)
    } catch {
      toast(t.micBlocked)
    } finally {
      setRecording(false)
    }
  }

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div className="row">
        <div className="grow">
          <div className="title">{patientName(task)}</div>
          <div className="small">
            {[task.patient.city, languageName, task.patient.age, task.patient.pregnant ? t.pregnantTag : null]
              .filter(Boolean)
              .join(' · ')}
          </div>
        </div>
        {patient?.profile.phone_full && (
          <a className="btn sm" href={`tel:${patient.profile.phone_full}`} style={{ textDecoration: 'none' }}>
            <Phone size={15} /> {t.call}
          </a>
        )}
      </div>
      <div className="card meadow">
        <div className="eyebrow" style={{ fontSize: 10.5 }}>
          {taskKind(t, task.kind)} · {priority(t, task.priority)}
        </div>
        <div className="strong" style={{ marginTop: 6 }}>{taskTitle(t, task.title)}</div>
        <small>{t.careOwner} · {task.assigned_name || t.coordinatorUnassigned}</small>
        {task.clinic_status && <div className="small">{t.clinicCall} · {t.clinicUnconfirmed}</div>}
        {task.detail && task.detail !== task.title && <div className="small">{readable(task.clinic_summary ?? task.detail, date)}</div>}
      </div>
      {patient && (
        <div className="card small stack" style={{ gap: 6 }}>
          <div className="strong">{t.snapshot}</div>
          {patient.appointments[0] && (
            <div>
              {t.next_}: {when(patient.appointments[0].slot, language)} · {specialty(t, patient.appointments[0].specialty)}
            </div>
          )}
          <div>
            {t.toolCycle}: {patient.cycle.status === 'empty' ? t.cycleNotLogged : patient.cycle.status === 'irregular' ? t.irregularShort : t.regular}
          </div>
          <div>
            {t.toolReminders}: {patient.reminders.map((r) => reminderTitle(t, r)).join(', ') || t.none}
          </div>
          {patient.timeline.slice(0, 5).map((event) => (
            <div key={event.id}>
              • {eventTitle(t, event.title)}
              {event.detail ? `: ${readable(event.detail, date)}` : ''} <span className="tiny">({ago(event.created_at, language)})</span>
            </div>
          ))}
        </div>
      )}
      {failed && <p role="alert" className="notice">{t.firstTaskRetry}</p>}
      {task.notes.map((n, i) => (
        <div key={i} className="card sand small">
          <b>{n.by}:</b> {n.text}
        </div>
      ))}
      <div className="composer" style={{ margin: 0 }}>
        <input value={note} onChange={(event) => setNote(event.target.value)} placeholder={t.noteHint} />
        <button className={`send ${recording ? 'listening' : ''}`} onClick={dictate} aria-label={t.noteHint}>
          {recording ? <Square size={15} fill="#fff" /> : <Mic size={18} />}
        </button>
      </div>
      <div className="row">
        {task.status === 'open' && (
          <button className="btn soft grow" disabled={changing} onClick={() => update({ status: 'in_progress', note: note || undefined })}>
            <PlayCircle size={17} /> {t.startTask}
          </button>
        )}
        {note && task.status !== 'open' && (
          <button className="btn soft grow" disabled={changing} onClick={() => update({ note })}>
            {t.sendNote}
          </button>
        )}
        {task.status !== 'done' && (
          <button className="btn grow" disabled={changing} onClick={() => update({ status: 'done', note: note || undefined })}>
            <CheckCheck size={17} /> {t.resolve}
          </button>
        )}
      </div>
    </div>
  )
}

export function Coordinator() {
  const { t, profile, signOut, language } = useApp()
  const [data, setData] = useState<{ tasks: Task[]; stats: Record<string, number> } | null>(null)
  const [filter, setFilter] = useState<Filter>('open')
  const [selected, setSelected] = useState<Task | null>(null)

  const [loadFailed, setLoadFailed] = useState(false)
  const load = useCallback(() => api.tasks().then(result => { setData(result); setLoadFailed(false) }).catch(() => setLoadFailed(true)), [])
  useEffect(() => {
    void load()
    const timer = window.setInterval(load, 15000)
    return () => window.clearInterval(timer)
  }, [load])

  const visible = data?.tasks.filter((task) => filter === 'all' || task.status === filter) ?? []
  const label = { open: t.open, in_progress: t.active, done: t.done, all: t.all }
  return (
    <div className="page">
      <div className="topbar">
        <span className="grow">
          <Wordmark />
        </span>
        <button className="icon-btn" onClick={load} aria-label={t.refresh}>
          <RefreshCw size={19} />
        </button>
        <button className="icon-btn" onClick={signOut} aria-label={t.signOut}>
          <LogOut size={19} />
        </button>
      </div>
      <div className="eyebrow" style={{ marginTop: 22 }}>{t.deskEyebrow}</div>
      <div className="display" style={{ marginTop: 6 }}>{profile?.name || t.deskTitle}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 20 }}>
        {(
          [
            [t.urgent, data?.stats.urgent, 'clay'],
            [t.open, data?.stats.open, 'meadow'],
            [t.active, data?.stats.in_progress, 'sand'],
            [t.done, data?.stats.done, ''],
          ] as const
        ).map(([title, count, tone]) => (
          <div key={title} className={`card ${tone}`} style={{ padding: 12 }}>
            <div style={{ fontSize: 24, fontWeight: 700 }}>{count ?? 0}</div>
            <div className="tiny">{title}</div>
          </div>
        ))}
      </div>
      <div className="chips scroll" style={{ marginTop: 16 }}>
        {FILTERS.map((key) => (
          <button key={key} className={`chip ${key === filter ? 'on' : ''}`} onClick={() => setFilter(key)}>
            {label[key]}
          </button>
        ))}
      </div>
      <div className="stack task-grid" style={{ marginTop: 14, gap: 10 }}>
        {loadFailed && <div className="notice" role="alert">{t.networkProblem}<button type="button" className="btn sm" onClick={load}>{t.retry}</button></div>}
        {!data && !loadFailed && <p role="status">{t.statusThinking}</p>}
        {data && visible.length === 0 && <div className="empty">{t.nothingHere}</div>}
        {visible.map((task) => (
          <button key={task.id} className="card tap row" onClick={() => setSelected(task)}>
            <span style={{ width: 10, height: 10, borderRadius: 5, background: PRIORITY[task.priority], flex: 'none' }} />
            <div className="grow">
              <div className="strong clamp-2">{taskTitle(t, task.title)}</div>
              <div className="tiny ellipsis">
                {[patientName(task), task.patient.city, taskKind(t, task.kind), ago(task.created_at, language)].filter(Boolean).join(' · ')}
              </div>
            </div>
            <div className="stack" style={{ gap: 3 }}><span className="pill-tag sand">{label[task.status]}</span>
              <small>{task.assigned_name || t.coordinatorUnassigned}</small>
              <small>{task.status === 'open' ? t.coordinatorStartNext : task.status === 'in_progress' ? t.coordinatorFollowUpNext : t.done}</small>
            </div>
          </button>
        ))}
      </div>
      <Sheet open={Boolean(selected)} onClose={() => setSelected(null)}>
        {selected && (
          <TaskDetail
            task={selected}
            onChange={() => {
              setSelected(null)
              void load()
            }}
          />
        )}
      </Sheet>
    </div>
  )
}
