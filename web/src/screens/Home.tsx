import {
  AlarmClock,
  ArrowRight,
  AudioLines,
  BookOpen,
  CalendarCheck2,
  CalendarHeart,
  ChevronRight,
  Eye,
  EyeOff,
  FileUp,
  HeartHandshake,
  MapPinned,
  PencilLine,
  Scan,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { ActionCard } from '../components/ActionCard'
import { Wordmark } from '../components/Brand'
import { Orb } from '../components/Orb'
import { Sheet } from '../components/Sheet'
import { api } from '../lib/api'
import { time, when } from '../lib/format'
import { fmt } from '../lib/i18n'
import { reminderTitle, specialty } from '../lib/labels'
import type { Card } from '../lib/types'
import { useApp, type Route } from '../state'

function Tool({ icon: Icon, title, route, onClick }: { icon: LucideIcon; title: string; route: Route; onClick?: () => void }) {
  const { go } = useApp()
  return (
    <button className="tool" onClick={onClick ?? (() => go(route))}>
      <span className="glyph">
        <Icon size={19} />
      </span>
      <span className="strong">{title}</span>
      <ChevronRight className="tool-arrow" size={18} aria-hidden />
    </button>
  )
}

function DayRow({ icon: Icon, children, route }: { icon: LucideIcon; children: ReactNode; route: Route }) {
  const { go } = useApp()
  return (
    <button className="list-row" onClick={() => go(route)}>
      <Icon size={19} color="var(--forest)" />
      <div className="grow">{children}</div>
      <ChevronRight size={18} color="var(--faint)" />
    </button>
  )
}

export type FirstTask = 'period' | 'doctor' | 'report' | 'late'

export function Home({ onExplore, onTask }: { onExplore: () => void; onTask: (task: FirstTask) => void }) {
  const { t, home, profile, language, open, go, refresh, toast, toggleDiscreet } = useApp()
  const [reviewing, setReviewing] = useState(false)
  const firstName = profile?.name?.split(' ')[0]
  const pending = home?.pending_cards ?? []
  const next = home?.appointments[0]
  const reminder = home?.reminders[0]
  const cycle = home?.cycle
  const discreet = Boolean(profile?.discreet)
  const late = (cycle?.days_until_next ?? 0) < 0

  const decide = async (card: Card, decision: 'confirm' | 'dismiss') => {
    await api.decide(card.id, decision)
    await refresh()
    toast(decision === 'confirm' ? t.saved : t.cancelled)
    if (pending.length <= 1) setReviewing(false)
  }

  return (
    <div className="page">
      <div className="topbar">
        <span className="home-top">
          <Wordmark />
        </span>
        <span className="grow" />
        <button
          className={`icon-btn ${discreet ? 'active' : ''}`}
          onClick={toggleDiscreet}
          aria-label={discreet ? t.showDetails : t.quickHide}
          aria-pressed={discreet}
          data-tour="hide"
        >
          {discreet ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
        <button className="icon-btn" onClick={() => go('profile')} aria-label={t.toolProfile}>
          <UserRound size={21} />
        </button>
      </div>

      {discreet && (
        <button className="discreet-chip" onClick={toggleDiscreet}>
          <EyeOff size={14} /> {t.discreetChip}
        </button>
      )}

      <div className="display" style={{ marginTop: 18 }}>
        {firstName ? fmt(t.hello, { name: firstName }) : t.helloAnon}
      </div>
      {pending.length > 0 && <button className="home-next" data-tour="prepared" type="button" onClick={() => setReviewing(true)}>
        <span>{t.nextStepReview}</span><span>{fmt(t.waitingCount, { n: pending.length })}</span><ArrowRight size={17} />
      </button>}
      <section className="home-first-tasks" aria-label={t.firstTaskTitle}>
        <h2>{t.firstTaskTitle}</h2>
        <div>
          <button type="button" onClick={() => onTask('period')}><CalendarHeart size={20} />{t.logPeriod}</button>
          <button type="button" onClick={() => onTask('doctor')}><MapPinned size={20} />{t.firstTaskDoctor}</button>
          <button type="button" onClick={() => onTask('report')}><FileUp size={20} />{t.firstTaskReport}</button>
        </div>
      </section>

      <div className="home-grid" style={{ marginTop: 24 }}>
        <div className="stack">
          <button className="card meadow tap" style={{ padding: 22 }} onClick={() => open({ kind: 'voice' })} data-tour="talk">
            <div className="row">
              <div className="grow">
                <div className="eyebrow" style={{ fontSize: 10.5 }}>{t.heroEyebrow}</div>
                <div className="title" style={{ marginTop: 10 }}>{t.talkTo}</div>
                <p className="body" style={{ marginTop: 4 }}>{t.heroBody}</p>
                <span className="row strong" style={{ gap: 8, marginTop: 16, fontSize: 14 }}>
                  <AudioLines size={18} /> {t.startConversation}
                </span>
              </div>
              <div className="orb-stage">
                <Orb size={108} />
              </div>
            </div>
          </button>
          <button className="card tap row" onClick={() => open({ kind: 'chat' })}>
            <PencilLine size={20} />
            <div className="grow">
              <div className="strong">{t.preferType}</div>
              <div className="small">{t.preferTypeBody}</div>
            </div>
            <ArrowRight size={20} />
          </button>

        </div>

        <div className="section" data-tour="ahead">
          <div className="eyebrow">{t.aheadEyebrow}</div>
          <div className="title" style={{ fontSize: 20, margin: '4px 0 12px' }}>{t.aheadTitle}</div>
          <div className="card" style={{ padding: '2px 18px' }}>
            <DayRow icon={CalendarCheck2} route="visits">
              {next ? (
                <>
                  <div className="strong">{when(next.slot, language)}</div>
                  <div className="small ellipsis private">{discreet ? t.cardAppointment : specialty(t, next.specialty)}</div>
                </>
              ) : (
                <div className="small">{t.noVisitShort}</div>
              )}
            </DayRow>
            <DayRow icon={AlarmClock} route="reminders">
              {reminder ? (
                <>
                  <div className="strong">{time(reminder.times[0], language)}</div>
                  <div className="small ellipsis private">{discreet ? t.cardReminder : reminderTitle(t, reminder)}</div>
                </>
              ) : (
                <div className="small">{t.noRemindersShort}</div>
              )}
            </DayRow>
            <DayRow icon={CalendarHeart} route="cycle">
              <div className="small private">
                {!cycle || cycle.status === 'empty'
                  ? t.logPeriodHint
                  : late
                    ? fmt(t.periodLate, { n: -(cycle.days_until_next ?? 0) })
                    : fmt(t.periodIn, { n: cycle.days_until_next ?? 0 })}
              </div>
            </DayRow>
          </div>
        </div>
      </div>

      <div className="section" data-tour="tools">
        <div className="eyebrow">{t.toolsEyebrow}</div>
        <div className="title" style={{ fontSize: 20, margin: '4px 0 14px' }}>{t.toolsTitle}</div>
        <div className="tool-grid">
          <Tool icon={CalendarCheck2} title={t.toolVisits} route="visits" />
          <Tool icon={AlarmClock} title={t.toolReminders} route="reminders" />
          <Tool icon={CalendarHeart} title={t.toolCycle} route="cycle" />
          <Tool icon={HeartHandshake} title={t.toolCareTeam} route="care" />
          <Tool icon={BookOpen} title={t.careResearch} route="workspace" onClick={onExplore} />
          <Tool icon={Scan} title={t.careWorkspace} route="workspace" />
          <Tool icon={UserRound} title={t.toolProfile} route="profile" />
        </div>
      </div>

      <Sheet open={reviewing} onClose={() => setReviewing(false)}>
        <div className="title" style={{ marginBottom: 14 }}>{t.nextStepReview}</div>
        <div className="stack">
          {pending.map((card) => (
            <ActionCard key={card.id} card={card} onDecide={decide} />
          ))}
        </div>
      </Sheet>
    </div>
  )
}
