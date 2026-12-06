import { ArrowRight, AudioLines, Bell, CalendarCheck2, EyeOff, MessageCircle, Phone } from 'lucide-react'
import { useState } from 'react'
import { ActionCard } from '../components/ActionCard'
import { Wordmark } from '../components/Brand'
import { MiniVoice } from '../components/MiniVoice'
import { Orb } from '../components/Orb'
import { Sheet } from '../components/Sheet'
import { api } from '../lib/api'
import { time, when } from '../lib/format'
import { reminderTitle, specialty } from '../lib/labels'
import type { Card } from '../lib/types'
import { useVoiceSession } from '../lib/voiceSession'
import { useApp } from '../state'

export type FirstTask = 'period' | 'doctor' | 'report' | 'late'

export function Home() {
  const { t, home, profile, language, open, go, refresh, toast, toggleDiscreet } = useApp()
  const { active } = useVoiceSession()
  const [sheet, setSheet] = useState<'notifications' | 'call' | null>(null)
  const firstName = profile?.name?.trim().split(/\s+/)[0]
  const pending = home?.pending_cards ?? []
  const next = home?.appointments.find(entry => entry.status === 'scheduled')
  const reminder = home?.reminders[0]
  const discreet = Boolean(profile?.discreet)
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format())
  const greeting = hour < 12 ? t.homeMorning : hour < 17 ? t.homeAfternoon : t.homeEvening

  const decide = async (card: Card, decision: 'confirm' | 'dismiss') => {
    await api.decide(card.id, decision)
    await refresh()
    toast(decision === 'confirm' ? t.saved : t.cancelled)
  }

  return <div className="page home-landing">
    <header className="topbar home-masthead">
      <span className="home-top"><Wordmark /></span>
      <span className="grow" />
      <button className="icon-btn home-notifications" type="button" aria-label={t.homeNotifications} onClick={() => setSheet('notifications')} data-tour="prepared">
        <Bell size={22} />{pending.length > 0 && <i />}
      </button>
      <button className="icon-btn" type="button" aria-label={t.homeCallHelp} onClick={() => setSheet('call')}><Phone size={21} /></button>
    </header>
    <div className="home-intro">
      <h1 className="display">{firstName ? `${greeting}, ${firstName}` : greeting}</h1>
      <p>{t.homeWelcome}</p>
      {discreet && <button className="discreet-chip" onClick={toggleDiscreet}><EyeOff size={14} />{t.discreetChip}</button>}
    </div>
    <section className="home-sakhi" data-tour="talk">
      <div className="home-sakhi-figure"><Orb size={126} /></div>
      <h2>{t.talkTo}</h2>
      <p>{t.heroBody}</p>
      <div className="home-sakhi-actions">
        <button type="button" className="btn" onClick={() => open({ kind: 'voice' })}><AudioLines size={19} />{t.homeVoice}</button>
        <button type="button" className="btn ghost" onClick={() => open({ kind: 'chat' })} data-tour="tools"><MessageCircle size={19} />{t.homeChat}</button>
      </div>
    </section>
    {active && <MiniVoice inline />}
    {next && <button type="button" className="home-visit" onClick={() => go('visits')} data-tour="ahead">
      <CalendarCheck2 size={23} /><span><strong>{t.cardAppointment}</strong><small>{when(next.slot, language)}{!discreet && ` · ${specialty(t, next.specialty)}`}</small></span><ArrowRight size={18} />
    </button>}
    <Sheet open={sheet === 'notifications'} onClose={() => setSheet(null)}>
      <div className="title">{t.homeNotifications}</div>
      <div className="stack">
        {pending.map(card => <ActionCard key={card.id} card={card} onDecide={decide} />)}
        {reminder && <button type="button" className="home-visit" onClick={() => { setSheet(null); go('reminders') }}>
          <Bell size={20} /><span><strong>{discreet ? t.cardReminder : reminderTitle(t, reminder)}</strong><small>{time(reminder.times[0], language)}</small></span><ArrowRight size={17} />
        </button>}
        {pending.length === 0 && !reminder && <p>{t.homeNoNotifications}</p>}
      </div>
    </Sheet>
    <Sheet open={sheet === 'call'} onClose={() => setSheet(null)}>
      <div className="stack">
        <h2 className="title">{t.homeCallHelp}</h2>
        {next?.facility_phone && <a className="btn soft" href={`tel:${next.facility_phone.replace(/[^+\d]/g, '')}`}><Phone size={18} />{next.facility_name}</a>}
        <button type="button" className="btn" onClick={() => { setSheet(null); open({ kind: 'voice', seed: t.homeCallbackPrompt }) }}>{t.homeCallback}</button>
      </div>
    </Sheet>
  </div>
}
