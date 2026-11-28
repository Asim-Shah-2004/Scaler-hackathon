import { AlarmClock } from 'lucide-react'
import { PageHead, TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { time, when } from '../lib/format'
import { fmt } from '../lib/i18n'
import { reminderTitle } from '../lib/labels'
import { useApp } from '../state'

export function Reminders() {
  const { t, home, language, refresh, toast, open } = useApp()
  const reminders = home?.reminders ?? []
  const stop = async (id: string) => {
    await api.stopReminder(id)
    await refresh()
    toast(t.cancelled)
  }
  return (
    <div className="page">
      <TopBar />
      <PageHead eyebrow={t.toolReminders} title={t.remindersTitle} />
      {reminders.length === 0 && (
        <button className="card meadow tap" onClick={() => open({ kind: 'voice', seed: t.suggest3 })}>
          <div className="strong">{t.noReminders}</div>
          <div className="link" style={{ marginTop: 10 }}>{t.talkTo}</div>
        </button>
      )}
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
            <button className="btn ghost sm" onClick={() => stop(reminder.id)}>
              {t.stopReminder}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
