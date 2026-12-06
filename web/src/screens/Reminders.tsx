import { useState } from 'react'
import { ConfirmChange } from '../components/ConfirmChange'
import { Sheet } from '../components/Sheet'
import { AlarmClock } from 'lucide-react'
import { PageHead, TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { time, todayIso, when } from '../lib/format'
import { fmt } from '../lib/i18n'
import { reminderTitle } from '../lib/labels'
import { useApp } from '../state'

export function Reminders() {
  const { t, home, language, refresh, toast, open } = useApp()
  const [selected, setSelected] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [day, setDay] = useState(todayIso())
  const [at, setAt] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const reminders = home?.reminders ?? []
  const stop = async (id: string) => {
    await api.stopReminder(id)
    void refresh().catch(() => undefined)
    toast(t.cancelled)
  }
  async function add() {
    if (busy || !title.trim() || !at) return
    setBusy(true)
    setFailed(false)
    try {
      await api.addReminder({ title: title.trim(), day, time: at })
      setAdding(false)
      setTitle('')
      setAt('')
      await refresh().catch(() => undefined)
      toast(t.saved)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="page">
      <TopBar />
      <PageHead eyebrow={t.toolReminders} title={t.remindersTitle} />
      <button type="button" className="btn block" onClick={() => { setFailed(false); setAdding(true) }}>{t.addReminder}</button>
      <button type="button" className="btn ghost sm" onClick={() => open({ kind: 'voice' })}>{t.askSakhi}</button>
      {reminders.length === 0 && <p className="body">{t.noReminders}</p>}
      <div className="card" style={{ padding: '4px 18px', display: reminders.length ? 'block' : 'none' }}>
        {reminders.map((reminder) => (
          <div key={reminder.id} className="list-row">
            <span className="glyph-sm">
              <AlarmClock size={18} />
            </span>
            <div className="grow">
              <div className="strong private">{reminderTitle(t, reminder)}</div>
              <div className="small">
                {reminder.times.map((v) => time(v, language)).join(', ')}
                {reminder.days && !reminder.on ? ` · ${fmt(t.lineDays, { n: reminder.days })}` : ''}
                {reminder.on ? ` · ${when(reminder.on, language)}` : ''}
              </div>
            </div>
            <button className="btn ghost sm" onClick={() => setSelected(reminder.id)}>
              {t.stopReminder}
            </button>
          </div>
        ))}
      </div>
      {selected && <ConfirmChange title={t.stopReminder} onClose={() => setSelected(null)} onConfirm={() => stop(selected)} />}
      <Sheet open={adding} label={t.addReminder} onClose={() => { if (!busy) setAdding(false) }}>
        <form className="stack" onSubmit={event => { event.preventDefault(); void add() }}>
          <h2 className="subtitle">{t.addReminder}</h2>
          <label className="workspace-field">{t.reminderWhat}<input required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} /></label>
          <label className="workspace-field">{t.startDate}<input required type="date" min={todayIso()} value={day} onChange={event => setDay(event.target.value)} /></label>
          <label className="workspace-field">{t.reminderTime}<input required type="time" value={at} onChange={event => setAt(event.target.value)} /></label>
          {failed && <p role="alert" className="notice">{t.reminderRetry}</p>}
          <button type="submit" className="btn block" disabled={busy || !title.trim() || !at}>{t.save}</button>
          <button type="button" className="btn block ghost" disabled={busy} onClick={() => setAdding(false)}>{t.back}</button>
        </form>
      </Sheet>
    </div>
  )
}
