import { CheckCheck, LogOut, Mic, Phone, PlayCircle, RefreshCw, Square } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Sheet } from '../components/Sheet'
import { api } from '../lib/api'
import { ago, SPECIALTY, when } from '../lib/format'
import { VoiceRecorder } from '../lib/recorder'
import type { Home, Task } from '../lib/types'
import { useApp } from '../state'

const PRIORITY_COLOR: Record<Task['priority'], string> = {
  critical: 'var(--red)',
  high: 'var(--accent)',
  medium: 'var(--yellow)',
  low: 'var(--faint)',
}
const FILTERS = ['open', 'in_progress', 'done', 'all'] as const
type Filter = (typeof FILTERS)[number]

function TaskDetail({ task, onChange }: { task: Task; onChange: () => void }) {
  const { toast, language } = useApp()
  const [patient, setPatient] = useState<(Home & { profile: { phone_full: string } }) | null>(null)
  const [note, setNote] = useState('')
  const [recording, setRecording] = useState(false)
  const recorder = useRef(new VoiceRecorder())

  useEffect(() => {
    api.patient(task.user_id).then(setPatient).catch(() => setPatient(null))
    const current = recorder.current
    return () => current.close()
  }, [task.user_id])

  const update = async (patch: { status?: string; note?: string }) => {
    await api.updateTask(task.id, patch)
    toast('Updated')
    setNote('')
    onChange()
  }

  const dictate = async () => {
    if (recording) return recorder.current.stop('speech')
    setRecording(true)
    try {
      const { blob, spoke } = await recorder.current.record({ silenceMs: 1400, noSpeechMs: 8000 })
      if (spoke) setNote((await api.transcribe(blob, language)).text)
    } catch {
      toast('Microphone unavailable')
    } finally {
      setRecording(false)
    }
  }

  return (
    <div className="col">
      <div className="row">
        <div className="grow">
          <div className="h2">{task.patient.name}</div>
          <div className="small muted">
            {task.patient.city ?? 'City unknown'} · {task.patient.language} {task.patient.age ? `· ${task.patient.age}y` : ''}
            {task.patient.pregnant ? ' · pregnant' : ''}
          </div>
        </div>
        {patient && (
          <a className="pill accent sm" href={`tel:${patient.profile.phone_full}`} style={{ textDecoration: 'none' }}>
            <Phone size={15} /> Call
          </a>
        )}
      </div>
      <div className="box lilac">
        <div className="tiny muted" style={{ fontWeight: 700 }}>
          {task.kind.toUpperCase()} · {task.priority}
        </div>
        <div className="h3">{task.title}</div>
        {task.detail && <div className="small">{task.detail}</div>}
      </div>
      {patient && (
        <div className="box small col" style={{ gap: 6 }}>
          <b>Patient snapshot</b>
          {patient.appointments[0] && (
            <div>
              Next: {when(patient.appointments[0].slot, language)} · {SPECIALTY[patient.appointments[0].specialty]}
            </div>
          )}
          <div>Cycle: {patient.cycle.status === 'empty' ? 'not logged' : `${patient.cycle.status}, avg ${patient.cycle.average_cycle_days}d`}</div>
          <div>Reminders: {patient.reminders.map((r) => r.title).join(', ') || 'none'}</div>
          {patient.timeline.slice(0, 5).map((e) => (
            <div key={e.id} className="muted">
              • {e.title} {e.detail ? `— ${e.detail}` : ''} <span className="tiny">({ago(e.created_at)})</span>
            </div>
          ))}
        </div>
      )}
      {task.notes.map((n, i) => (
        <div key={i} className="box sage small">
          <b>{n.by}:</b> {n.text}
        </div>
      ))}
      <div className="composer">
        <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note for the patient (speak or type)" />
        <button className={`round-btn ${recording ? 'ink' : ''}`} onClick={dictate} aria-label="Dictate note">
          {recording ? <Square size={16} /> : <Mic size={18} />}
        </button>
      </div>
      <div className="row">
        {task.status === 'open' && (
          <button className="pill soft grow" onClick={() => update({ status: 'in_progress', note: note || undefined })}>
            <PlayCircle size={17} /> Start
          </button>
        )}
        {note && task.status !== 'open' && (
          <button className="pill soft grow" onClick={() => update({ note })}>
            Send note
          </button>
        )}
        {task.status !== 'done' && (
          <button className="pill grow" onClick={() => update({ status: 'done', note: note || undefined })}>
            <CheckCheck size={17} /> Resolve
          </button>
        )}
      </div>
    </div>
  )
}

export function Coordinator() {
  const { profile, signOut } = useApp()
  const [data, setData] = useState<{ tasks: Task[]; stats: Record<string, number> } | null>(null)
  const [filter, setFilter] = useState<Filter>('open')
  const [selected, setSelected] = useState<Task | null>(null)

  const load = useCallback(() => api.tasks().then(setData).catch(() => undefined), [])
  useEffect(() => {
    void load()
    const timer = window.setInterval(load, 15000)
    return () => window.clearInterval(timer)
  }, [load])

  const visible = data?.tasks.filter((task) => filter === 'all' || task.status === filter) ?? []
  return (
    <div className="screen gradient-top" style={{ paddingBottom: 40 }}>
      <div className="row">
        <div className="grow">
          <div className="muted small">Care coordinator</div>
          <div className="h2">{profile?.name || 'Coordinator desk'}</div>
        </div>
        <button className="round-btn glass" onClick={load} aria-label="Refresh">
          <RefreshCw size={18} />
        </button>
        <button className="round-btn glass" onClick={signOut} aria-label="Sign out">
          <LogOut size={18} />
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 16 }}>
        {[
          ['Urgent', data?.stats.urgent, 'peach'],
          ['Open', data?.stats.open, 'lilac'],
          ['Active', data?.stats.in_progress, 'sky'],
          ['Done', data?.stats.done, 'sage'],
        ].map(([title, count, tone]) => (
          <div key={String(title)} className={`box ${tone}`} style={{ padding: 12 }}>
            <div style={{ fontSize: 24, fontWeight: 800 }}>{count ?? 0}</div>
            <div className="tiny muted">{title}</div>
          </div>
        ))}
      </div>
      <div className="chips" style={{ marginTop: 14 }}>
        {FILTERS.map((key) => (
          <button
            key={key}
            className="chip"
            style={key === filter ? { background: 'var(--ink)', color: '#fff' } : undefined}
            onClick={() => setFilter(key)}
          >
            {key.replace('_', ' ')}
          </button>
        ))}
      </div>
      <div className="col" style={{ marginTop: 12 }}>
        {visible.length === 0 && <div className="empty">Nothing here. New patient requests appear automatically.</div>}
        {visible.map((task) => (
          <button key={task.id} className="box tap" style={{ textAlign: 'left' }} onClick={() => setSelected(task)}>
            <div className="row">
              <span style={{ width: 10, height: 10, borderRadius: 5, background: PRIORITY_COLOR[task.priority], flex: 'none' }} />
              <div className="grow">
                <div style={{ fontWeight: 700 }} className="ellipsis">
                  {task.title}
                </div>
                <div className="tiny muted ellipsis">
                  {task.patient.name} · {task.patient.city ?? '—'} · {task.kind} · {ago(task.created_at)}
                </div>
              </div>
              <span className="tag" style={{ background: 'var(--bg)' }}>
                {task.status.replace('_', ' ')}
              </span>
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
