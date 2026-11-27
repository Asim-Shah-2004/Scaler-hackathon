import { AlarmClock, CalendarCheck2, Droplet, EyeOff, HeartHandshake, Phone, Video } from 'lucide-react'
import { ActionCard } from '../components/ActionCard'
import { MicOrb } from '../components/MicOrb'
import { api } from '../lib/api'
import { ago, SPECIALTY, time12, todayIso, when } from '../lib/format'
import { suggestions } from '../lib/i18n'
import type { Card } from '../lib/types'
import { useApp } from '../state'

export function Home({ onHide }: { onHide: () => void }) {
  const { t, home, profile, language, openTalk, refresh, toast } = useApp()
  const discreet = Boolean(profile?.discreet)
  const decide = async (card: Card, decision: 'confirm' | 'dismiss') => {
    await api.decide(card.id, decision)
    await refresh()
    toast(decision === 'confirm' ? t.confirmed : t.dismissed)
  }
  const logToday = async () => {
    await api.logPeriod({ start_date: todayIso() })
    await refresh()
    toast(t.confirmed)
  }
  const next = home?.appointments[0]
  const cycle = home?.cycle
  const firstName = profile?.name?.split(' ')[0]

  return (
    <div className="screen gradient-top">
      <div className="row">
        <div className="grow">
          <div className="muted small">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          <div className="h2">
            {t.greeting}
            {firstName ? `, ${firstName}` : ''}
          </div>
        </div>
        <button className="round-btn glass" onClick={onHide} aria-label={t.quickHide}>
          <EyeOff size={19} />
        </button>
      </div>

      <div className="box lilac" style={{ marginTop: 16, padding: 20 }}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="grow">
            <div className="h2">{discreet ? 'How can I help?' : t.heroTitle}</div>
            <p className="muted small" style={{ marginTop: 6 }}>
              {t.heroBody}
            </p>
          </div>
          <MicOrb phase="idle" onTap={() => openTalk()} label={t.tapToSpeak} />
        </div>
        <div className="chips" style={{ marginTop: 16 }}>
          {suggestions(language).slice(0, 4).map((text) => (
            <button key={text} className="chip" onClick={() => openTalk(text)}>
              {text}
            </button>
          ))}
        </div>
      </div>

      {home && home.pending_cards.length > 0 && (
        <>
          <div className="section-title">{t.pending}</div>
          <div className="col">
            {home.pending_cards.map((card) => (
              <ActionCard key={card.id} card={card} onDecide={decide} />
            ))}
          </div>
        </>
      )}

      <div className="section-title">{t.nextAppointment}</div>
      <div className="box sky">
        {next ? (
          <div className="col" style={{ gap: 10 }}>
            <div className="row">
              <span className="disc">{next.mode === 'teleconsult' ? <Video size={18} /> : <CalendarCheck2 size={18} />}</span>
              <div className="grow">
                <div className="h3">{when(next.slot, language)}</div>
                <div className="small muted ellipsis">
                  {discreet ? 'Visit' : SPECIALTY[next.specialty]} · {next.facility_name}
                </div>
              </div>
            </div>
            {next.facility_phone && (
              <a className="pill light sm" href={`tel:${next.facility_phone.replace(/\s/g, '')}`} style={{ textDecoration: 'none' }}>
                <Phone size={16} /> {t.call}
              </a>
            )}
          </div>
        ) : (
          <div className="small muted">{t.noAppointment}</div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 12 }}>
        <div className="box peach">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="h3">{t.reminders}</span>
            <span className="disc sm">
              <AlarmClock size={15} />
            </span>
          </div>
          <div className="col" style={{ gap: 6, marginTop: 10 }}>
            {home?.reminders.length ? (
              home.reminders.slice(0, 3).map((r) => (
                <div key={r.id} className="small">
                  <b>{time12(r.times[0])}</b> <span className="muted">{discreet ? 'Reminder' : r.title}</span>
                </div>
              ))
            ) : (
              <div className="tiny muted">{t.noReminders}</div>
            )}
          </div>
        </div>
        <div className="box sage">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="h3">{discreet ? 'Calendar' : t.cycle}</span>
            <span className="disc sm">
              <Droplet size={15} />
            </span>
          </div>
          {cycle && cycle.status !== 'empty' ? (
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: 30, fontWeight: 800 }}>{Math.max(0, cycle.days_until_next ?? 0)}</div>
              <div className="tiny muted">
                {t.periodIn} {t.days}
              </div>
            </div>
          ) : (
            <button className="pill sm" style={{ marginTop: 12, width: '100%' }} onClick={logToday}>
              {t.logPeriod}
            </button>
          )}
        </div>
      </div>

      <div className="section-title">{t.careTeam}</div>
      <div className="box">
        <div className="row">
          <span className="disc ink">
            <HeartHandshake size={18} />
          </span>
          <div className="grow">
            <div className="h3">
              {home?.care.open_requests ?? 0} open · {home?.care.in_progress ?? 0} in progress
            </div>
            <div className="tiny muted">A care coordinator follows every request until it is done</div>
          </div>
        </div>
        {home?.timeline.slice(0, 4).map((event) => (
          <div key={event.id} className="list-item">
            <span className="dot" style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--accent)' }} />
            <div className="grow">
              <div className="small" style={{ fontWeight: 600 }}>
                {event.title}
              </div>
              {!discreet && event.detail && <div className="tiny muted ellipsis">{event.detail}</div>}
            </div>
            <span className="tiny muted">{ago(event.created_at)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
