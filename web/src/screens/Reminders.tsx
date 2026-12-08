import { useEffect, useState } from 'react'
import { ConfirmChange } from '../components/ConfirmChange'
import { Sheet } from '../components/Sheet'
import { AlarmClock, Pencil } from 'lucide-react'
import { PageHead, TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { time, todayIso, when } from '../lib/format'
import { fmt } from '../lib/i18n'
import { reminderTitle } from '../lib/labels'
import { useApp } from '../state'

export type ReminderDraft = { title: string; day: string; time: string }

export function Reminders({ draft, onDraftShown }: { draft: ReminderDraft | null; onDraftShown: () => void }) {
  const { t, home, language, refresh, toast, open } = useApp()
  const [selected, setSelected] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [day, setDay] = useState(todayIso())
  const [at, setAt] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!draft) return
    setTitle(draft.title)
    setDay(draft.day)
    setAt(draft.time)
    setFailed(false)
    setRenaming(null)
    setAdding(true)
    onDraftShown()
  }, [draft, onDraftShown])

  const reminders = home?.reminders ?? []
  const stop = async (id: string) => {
    await api.stopReminder(id)
    void refresh().catch(() => undefined)
    toast(t.cancelled)
  }
  async function add() {
    if (busy || !title.trim() || (!at && !renaming)) return
    setBusy(true)
    setFailed(false)
    try {
      if (renaming) await api.renameReminder(renaming, title.trim())
      else await api.addReminder({ title: title.trim(), day, time: at })
      setRenaming(null)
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
      <button type="button" className="btn block" onClick={() => { setFailed(false); setRenaming(null); setTitle(''); setDay(todayIso()); setAt(''); setAdding(true) }}>{t.addReminder}</button>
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
            <button type="button" className="icon-btn" aria-label={t.reminderRename} onClick={() => {
              setRenaming(reminder.id)
              setTitle(reminderTitle(t, reminder))
              setFailed(false)
              setAdding(true)
            }}><Pencil size={17} /></button>
            <button className="btn ghost sm" onClick={() => setSelected(reminder.id)}>
              {t.stopReminder}
            </button>
          </div>
        ))}
      </div>
      {selected && <ConfirmChange title={t.stopReminder} onClose={() => setSelected(null)} onConfirm={() => stop(selected)} />}
      <Sheet open={adding} label={renaming ? t.reminderRename : t.addReminder} onClose={() => { if (!busy) setAdding(false) }}>
        <form className="stack" onSubmit={event => { event.preventDefault(); void add() }}>
          <h2 className="subtitle">{renaming ? t.reminderRename : t.addReminder}</h2>
          <label className="workspace-field">{t.reminderWhat}<input required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} /></label>
          {!renaming && <><label className="workspace-field">{t.startDate}<input required type="date" min={todayIso()} value={day} onChange={event => setDay(event.target.value)} /></label>
          <label className="workspace-field">{t.reminderTime}<input required type="time" value={at} onChange={event => setAt(event.target.value)} /></label></>}
          {failed && <p role="alert" className="notice">{t.reminderRetry}</p>}
          <button type="submit" className="btn block" disabled={busy || !title.trim() || (!at && !renaming)}>{t.save}</button>
          <button type="button" className="btn block ghost" disabled={busy} onClick={() => setAdding(false)}>{t.back}</button>
        </form>
      </Sheet>
    </div>
  )
}
