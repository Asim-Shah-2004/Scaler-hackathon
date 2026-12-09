import {
  AlarmClock,
  ArrowRight,
  AudioLines,
  CalendarCheck2,
  CalendarHeart,
  ChevronRight,
  Eye,
  EyeOff,
  PencilLine,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { ActionCard } from '../components/ActionCard'
import { WhatsappConnection } from '../components/WhatsappConnection'
import { Wordmark } from '../components/Brand'
import { MiniVoice } from '../components/MiniVoice'
import { VapiCall } from '../components/VapiCall'
import { Orb } from '../components/Orb'
import { Sheet } from '../components/Sheet'
import { api } from '../lib/api'
import { time, when } from '../lib/format'
import { fmt } from '../lib/i18n'
import { reminderTitle, specialty } from '../lib/labels'
import type { Card } from '../lib/types'
import { useVoiceSession } from '../lib/voiceSession'
import { useApp, type Route } from '../state'

function DayRow({ icon: Icon, children, onSelect }: { icon: LucideIcon; children: ReactNode; onSelect: () => void }) {
  return (
    <button className="list-row" onClick={onSelect}>
      <Icon size={19} color="var(--forest)" />
      <div className="grow">{children}</div>
      <ChevronRight size={18} color="var(--faint)" />
    </button>
  )
}

export function DayAheadButton() {
  const { t, home, profile, language, go, open } = useApp()
  const [expanded, setExpanded] = useState(false)
  const next = home?.appointments[0]
  const reminder = home?.reminders[0]
  const cycle = home?.cycle
  const discreet = Boolean(profile?.discreet)

  function select(route: Route) {
    setExpanded(false)
    open(null)
    go(route)
  }

  return <>
    <button type="button" className="icon-btn" onClick={() => setExpanded(true)} aria-label={t.aheadTitle} title={t.aheadTitle} data-tour="ahead">
      <CalendarCheck2 size={21} />
    </button>
    <Sheet open={expanded} onClose={() => setExpanded(false)} label={t.aheadTitle}>
      <h2 className="subtitle">{t.aheadTitle}</h2>
      <DayRow icon={CalendarCheck2} onSelect={() => select('visits')}>
        {next ? <>
          <div className="strong">{when(next.slot, language)}</div>
          <div className="small ellipsis private">{discreet ? t.cardAppointment : specialty(t, next.specialty)}</div>
        </> : <div className="small">{t.noVisitShort}</div>}
      </DayRow>
      <DayRow icon={AlarmClock} onSelect={() => select('reminders')}>
        {reminder ? <>
          <div className="strong">{time(reminder.times[0], language)}</div>
          <div className="small ellipsis private">{discreet ? t.cardReminder : reminderTitle(t, reminder)}</div>
        </> : <div className="small">{t.noRemindersShort}</div>}
      </DayRow>
      {profile?.gender !== 'male' && <DayRow icon={CalendarHeart} onSelect={() => select('cycle')}>
        <div className="small private">{!cycle || cycle.status === 'empty' ? t.logPeriodHint
          : (cycle.days_until_next ?? 0) < 0 ? fmt(t.periodLate, { n: -(cycle.days_until_next ?? 0) })
            : fmt(t.periodIn, { n: cycle.days_until_next ?? 0 })}</div>
      </DayRow>}
    </Sheet>
  </>
}

export function Home() {
  const { t, home, profile, open, go, refresh, toast, toggleDiscreet, language } = useApp()
  const [benefitTotal, setBenefitTotal] = useState(0)
  const [benefitCount, setBenefitCount] = useState(0)
  useEffect(() => { if (profile?.gender !== 'male' && !profile?.discreet) api.benefits().then(found => { setBenefitTotal(found.total_inr); setBenefitCount(found.eligible.length + found.possible.length) }).catch(() => undefined) }, [profile?.gender, profile?.discreet, profile?.pregnant, profile?.city])
  const { active } = useVoiceSession()
  const [reviewing, setReviewing] = useState(false)
  const firstName = profile?.name?.split(' ')[0]
  const pending = home?.pending_cards ?? []
  const discreet = Boolean(profile?.discreet)

  const decide = async (card: Card, decision: 'confirm' | 'dismiss') => {
    await api.decide(card.id, decision)
    await refresh()
    toast(decision === 'confirm' ? t.saved : t.cancelled)
    if (pending.length <= 1) setReviewing(false)
  }

  return (
    <div className="page home-choice">
      <div className="topbar">
        <span className="home-top">
          <Wordmark />
        </span>
        <span className="grow" />
        <VapiCall />
        <WhatsappConnection />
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

      <div className="display home-greeting">
        {firstName ? fmt(t.hello, { name: firstName }) : t.helloAnon}
      </div>
      {pending.length > 0 && <button className="home-next" data-tour="prepared" type="button" onClick={() => setReviewing(true)}>
        <span>{t.nextStepReview}</span><span>{fmt(t.waitingCount, { n: pending.length })}</span><ArrowRight size={17} />
      </button>}
      {(benefitTotal > 0 || benefitCount > 0) && <button className="home-next" type="button" onClick={() => go('benefits')}>
        <span>{benefitTotal > 0 ? fmt(t.benefitsHint, { amount: new Intl.NumberFormat(language, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(benefitTotal) }) : fmt(t.benefitsHintCount, { n: String(benefitCount) })}</span><ArrowRight size={17} />
      </button>}
      <div className="home-grid home-choices-grid">
        <div className="stack">
          <button className="card meadow tap home-voice-choice" onClick={() => open({ kind: 'voice' })} data-tour="talk">
            <div className="row">
              <div className="grow">
                <div className="title" style={{ marginTop: 10 }}>{t.talkTo}</div>
                <span className="row strong" style={{ gap: 8, marginTop: 16, fontSize: 14 }}>
                  <AudioLines size={18} /> {t.startConversation}
                </span>
              </div>
              <div className="orb-stage">
                <Orb size={108} />
              </div>
            </div>
          </button>
          <button className="card tap row" onClick={() => open({ kind: 'chat' })} data-tour="tools">
            <PencilLine size={20} />
            <div className="grow">
              <div className="strong">{t.preferType}</div>
            </div>
            <ArrowRight size={20} />
          </button>
          <div className="home-calendar"><DayAheadButton /></div>
        </div>
      </div>

      {active && <MiniVoice />}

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
