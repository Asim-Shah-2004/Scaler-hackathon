import {
  AlarmClock,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  CalendarCheck2,
  CalendarHeart,
  EyeOff,
  HeartHandshake,
  MapPinned,
  PencilLine,
  Sprout,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { Wordmark } from '../components/Brand'
import { Orb } from '../components/Orb'
import { ActionCard } from '../components/ActionCard'
import { api } from '../lib/api'
import { time, when } from '../lib/format'
import { fmt } from '../lib/i18n'
import { specialty } from '../lib/labels'
import type { Card } from '../lib/types'
import { useApp, type Route } from '../state'

function Tool({ icon: Icon, title, body, route }: { icon: LucideIcon; title: string; body: string; route: Route }) {
  const { go } = useApp()
  return (
    <button className="tool" onClick={() => go(route)}>
      <span className="glyph">
        <Icon size={19} />
      </span>
      <span>
        <span className="strong" style={{ display: 'block' }}>
          {title}
        </span>
        <span className="tiny">{body}</span>
      </span>
    </button>
  )
}

export function Home({ onHide }: { onHide: () => void }) {
  const { t, home, profile, language, open, go, refresh, toast } = useApp()
  const firstName = profile?.name?.split(' ')[0]
  const pending = home?.pending_cards ?? []
  const next = home?.appointments[0]
  const reminder = home?.reminders[0]
  const cycle = home?.cycle
  const discreet = Boolean(profile?.discreet)

  const decide = async (card: Card, decision: 'confirm' | 'dismiss') => {
    await api.decide(card.id, decision)
    await refresh()
    toast(decision === 'confirm' ? t.saved : t.cancelled)
  }

  return (
    <div className="page">
      <div className="topbar">
        <span className="grow">
          <Wordmark />
        </span>
        <button className="icon-btn" onClick={onHide} aria-label={t.quickHide} data-tour="hide">
          <EyeOff size={20} />
        </button>
        <button className="icon-btn" onClick={() => go('profile')} aria-label={t.toolProfile}>
          <UserRound size={21} />
        </button>
      </div>

      <div className="display" style={{ marginTop: 26 }}>
        {firstName ? fmt(t.hello, { name: firstName }) : t.helloAnon}
        <br />
        {t.homeHeadline}
      </div>
      {profile?.city && <p className="body" style={{ marginTop: 8 }}>{profile.city}</p>}

      <button className="card meadow tap" style={{ marginTop: 22, padding: 20 }} onClick={() => open({ kind: 'voice' })} data-tour="talk">
        <div className="row" style={{ alignItems: 'center' }}>
          <div className="grow">
            <div className="eyebrow" style={{ fontSize: 10.5 }}>
              {t.heroEyebrow}
            </div>
            <div className="title" style={{ marginTop: 10 }}>
              {t.talkTo}
            </div>
            <p className="body" style={{ marginTop: 6 }}>
              {t.heroBody}
            </p>
            <span className="row strong" style={{ gap: 8, marginTop: 16, fontSize: 14 }}>
              <AudioLines size={18} /> {t.startConversation}
            </span>
          </div>
          <div className="orb-stage">
            <Orb size={112} />
          </div>
        </div>
      </button>

      <button className="card tap row" style={{ marginTop: 12 }} onClick={() => open({ kind: 'chat' })}>
        <PencilLine size={20} />
        <div className="grow">
          <div className="strong">{t.preferType}</div>
          <div className="small">{t.preferTypeBody}</div>
        </div>
        <ArrowRight size={20} />
      </button>

      <div data-tour="prepared">
        {pending.length > 0 && (
          <div className="card sand" style={{ marginTop: 12 }}>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <Sprout size={20} color="var(--forest)" />
              <div className="grow">
                <div className="strong">{t.preparedBy}</div>
                <div className="small">{t.waitingOk}</div>
              </div>
            </div>
            <div className="stack" style={{ marginTop: 14 }}>
              {pending.slice(0, 2).map((card) => (
                <ActionCard key={card.id} card={card} onDecide={decide} />
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="section" data-tour="ahead">
        <div className="section-head">
          <div>
            <div className="eyebrow">{t.aheadEyebrow}</div>
            <div className="title" style={{ fontSize: 20, marginTop: 4 }}>
              {t.aheadTitle}
            </div>
          </div>
          <button className="icon-btn" onClick={() => go('care')} aria-label={t.toolCareTeam}>
            <ArrowUpRight size={22} />
          </button>
        </div>
        <div className="stack" style={{ gap: 10 }}>
          <button className="card tap row" onClick={() => go('visits')}>
            <CalendarCheck2 size={20} color="var(--forest)" />
            <div className="grow">
              {next ? (
                <>
                  <div className="strong">{when(next.slot, language)}</div>
                  <div className="small ellipsis">
                    {discreet ? t.cardAppointment : specialty(t, next.specialty)} · {next.facility_name}
                  </div>
                </>
              ) : (
                <div className="small">{t.noVisit}</div>
              )}
            </div>
          </button>
          <button className="card tap row" onClick={() => go('reminders')}>
            <AlarmClock size={20} color="var(--forest)" />
            <div className="grow">
              {reminder ? (
                <>
                  <div className="strong">{time(reminder.times[0], language)}</div>
                  <div className="small ellipsis">{discreet ? t.cardReminder : reminder.title}</div>
                </>
              ) : (
                <div className="small">{t.noReminders}</div>
              )}
            </div>
          </button>
          <button className="card tap row" onClick={() => go('cycle')}>
            <CalendarHeart size={20} color="var(--forest)" />
            <div className="grow small">
              {cycle && cycle.status !== 'empty'
                ? (cycle.days_until_next ?? 0) < 0
                  ? fmt(t.periodLate, { n: -(cycle.days_until_next ?? 0) })
                  : fmt(t.periodIn, { n: cycle.days_until_next ?? 0 })
                : t.logPeriodHint}
            </div>
          </button>
        </div>
      </div>

      <div className="section" data-tour="tools">
        <div className="eyebrow">{t.toolsEyebrow}</div>
        <div className="title" style={{ fontSize: 20, margin: '4px 0 14px' }}>
          {t.toolsTitle}
        </div>
        <div className="tool-grid">
          <Tool icon={CalendarCheck2} title={t.toolVisits} body={t.toolVisitsBody} route="visits" />
          <Tool icon={AlarmClock} title={t.toolReminders} body={t.toolRemindersBody} route="reminders" />
          <Tool icon={CalendarHeart} title={t.toolCycle} body={t.toolCycleBody} route="cycle" />
          <Tool icon={HeartHandshake} title={t.toolCareTeam} body={t.toolCareTeamBody} route="care" />
          <Tool icon={MapPinned} title={t.toolClinics} body={t.toolClinicsBody} route="clinics" />
          <Tool icon={UserRound} title={t.toolProfile} body={t.toolProfileBody} route="profile" />
        </div>
      </div>
      <p className="tiny center" style={{ marginTop: 28 }}>
        {home?.care.open_requests ? fmt(t.careOpen, { n: home.care.open_requests }) : t.careNone}
      </p>
    </div>
  )
}
