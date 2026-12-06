import { CalendarHeart, FileUp, HeartPulse, MapPinned } from 'lucide-react'
import { WHATSAPP_JOIN } from '../components/WhatsappConnection'
import { useState } from 'react'
import { api } from '../lib/api'
import { useApp } from '../state'
import type { FirstTask } from './Home'

export function Onboarding({ onDone }: { onDone: (task?: FirstTask) => void }) {
  const { t, profile, setProfile } = useApp()
  const [discreet, setDiscreet] = useState(Boolean(profile?.discreet))
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const choices = [
    { task: 'period', label: t.logPeriod, Icon: CalendarHeart },
    { task: 'late', label: t.firstTaskLate, Icon: HeartPulse },
    { task: 'doctor', label: t.firstTaskDoctor, Icon: MapPinned },
    { task: 'report', label: t.firstTaskReport, Icon: FileUp },
  ] as const

  async function finish(task?: FirstTask) {
    setBusy(true)
    setFailed(false)
    try {
      const saved = await api.updateMe({ discreet, onboarded: true })
      setProfile(saved)
      onDone(task)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return <div className="page fill">
    <div className="head">
      <h1 className="display">{t.firstTaskTitle}</h1>
      <p className="body">{t.firstTaskIntro}</p>
    </div>
    <div className="stack first-task-picker" aria-busy={busy}>
      {choices.map(({ task, label, Icon }) => <button key={task} type="button" className="btn soft" disabled={busy} onClick={() => void finish(task)}>
        <Icon size={19} />{label}
      </button>)}
    </div>
    <label className="shared-phone-choice">
      <input type="checkbox" checked={discreet} disabled={busy} onChange={event => setDiscreet(event.target.checked)} />
      <span>{t.discreetOn}<small>{t.sharedPhoneHint}</small></span>
    </label>
    <a className="btn block ghost" href={WHATSAPP_JOIN} target="_blank" rel="noreferrer">{t.whatsappConnect}</a>
    {failed && <p className="notice" role="alert">{t.firstTaskRetry}</p>}
    <button type="button" className="btn block ghost" disabled={busy} onClick={() => void finish()}>{t.firstTaskExplore}</button>
  </div>
}
