import { ArrowUpRight, Check, X } from 'lucide-react'
import type { Glance, GlanceReminder, GlanceVisit } from '../lib/types'
import { useApp } from '../state'

type Props = { glance: Glance; onStep: (say: string) => void; onClose: () => void; onOpen: (screen: string) => void }

const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + (m || 0)
}

function DayTrack({ reminders }: { reminders: GlanceReminder[] }) {
  const start = 6 * 60
  const span = 18 * 60
  const now = new Date()
  const nowAt = Math.min(100, Math.max(0, ((now.getHours() * 60 + now.getMinutes() - start) / span) * 100))
  const dots = reminders.flatMap((r) => r.times.map((time) => ({ time, title: r.title, taken: r.taken })))
  return (
    <div className="glance-track" aria-hidden>
      <i className="glance-track-line" />
      <i className="glance-track-now" style={{ left: `${nowAt}%` }} />
      {dots.map((dot, i) => (
        <span key={`${dot.title}-${dot.time}-${i}`} className={`glance-dot${dot.taken ? ' taken' : ''}`} style={{ left: `${Math.min(100, Math.max(0, ((minutes(dot.time) - start) / span) * 100))}%`, animationDelay: `${i * 90}ms` }}>
          <b>{dot.time}</b>
        </span>
      ))}
      <small className="glance-track-a">6 AM</small>
      <small className="glance-track-b">12 AM</small>
    </div>
  )
}

function ReminderRows({ reminders }: { reminders: GlanceReminder[] }) {
  const { t } = useApp()
  if (!reminders.length) return <p className="glance-empty">{t.glanceNoReminders}</p>
  return (
    <ul className="glance-rows">
      {reminders.map((r, i) => (
        <li key={`${r.title}-${i}`} style={{ animationDelay: `${i * 80}ms` }}>
          <span className="glance-time">{r.times.join(' · ') || '—'}</span>
          <span className="glance-title">{r.title}</span>
          {r.taken && <span className="glance-chip done"><Check size={12} /> {t.glanceTaken}</span>}
        </li>
      ))}
    </ul>
  )
}

function VisitTiles({ visits }: { visits: GlanceVisit[] }) {
  const { t, language } = useApp()
  if (!visits.length) return <p className="glance-empty">{t.glanceNoVisits}</p>
  return (
    <ul className="glance-visits">
      {visits.map((v, i) => {
        const when = v.slot ? new Date(v.slot) : undefined
        const waiting = v.status === 'pending_clinic' || v.status === 'requested'
        return (
          <li key={`${v.slot}-${i}`} style={{ animationDelay: `${i * 90}ms` }}>
            <div className="glance-date">
              <strong>{when ? when.getDate() : '—'}</strong>
              <small>{when ? when.toLocaleDateString(language, { month: 'short' }) : ''}</small>
            </div>
            <div>
              <span className="glance-title">{v.specialty}</span>
              <small>{[when?.toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' }), v.clinic].filter(Boolean).join(' · ')}</small>
            </div>
            <span className={`glance-chip${waiting ? ' wait' : ' done'}`}>{waiting ? t.glanceCalling : t.glanceConfirmed}</span>
          </li>
        )
      })}
    </ul>
  )
}

function CycleRing({ glance }: { glance: Glance }) {
  const { t, language } = useApp()
  const c = glance.cycle
  if (!c || c.status === 'empty') return <p className="glance-empty">{t.glanceNoCycle}</p>
  const length = c.average_cycle_days ?? 28
  const day = c.cycle_day ?? 0
  const r = 52
  const full = 2 * Math.PI * r
  const shown = Math.min(1, day / length)
  const late = (c.days_until_next ?? 0) < 0
  const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(language, { day: 'numeric', month: 'short' }) : '')
  return (
    <div className="glance-cycle">
      <svg viewBox="0 0 128 128" className="glance-ring" aria-hidden>
        <circle cx="64" cy="64" r={r} className="glance-ring-bg" />
        <circle cx="64" cy="64" r={r} className={`glance-ring-fg${late ? ' late' : ''}`} strokeDasharray={full} strokeDashoffset={full * (1 - shown)} transform="rotate(-90 64 64)" />
        <text x="64" y="60" textAnchor="middle" className="glance-ring-num">{day || '—'}</text>
        <text x="64" y="80" textAnchor="middle" className="glance-ring-lbl">{t.glanceCycleDay}</text>
      </svg>
      <dl>
        <div><dt>{late ? t.glanceLate : t.glanceNextPeriod}</dt><dd>{late ? `${Math.abs(c.days_until_next ?? 0)} ${t.glanceDays}` : `${date(c.next_start)} · ${c.days_until_next} ${t.glanceDays}`}</dd></div>
        {c.fertile_window && <div><dt>{t.glanceFertile}</dt><dd>{date(c.fertile_window[0])} – {date(c.fertile_window[1])}</dd></div>}
        <div><dt>{t.glanceCycleLength}</dt><dd>{length} {t.glanceDays} · {c.irregular ? t.glanceIrregular : t.glanceRegular}</dd></div>
      </dl>
    </div>
  )
}

function CareStats({ glance }: { glance: Glance }) {
  const { t } = useApp()
  const care = glance.care
  const cells = [
    [care?.open_requests ?? 0, t.glanceOpen],
    [care?.in_progress ?? 0, t.glanceInProgress],
    [care?.referrals.length ?? 0, t.glanceReferrals],
  ] as const
  return (
    <>
      <div className="glance-stats">
        {cells.map(([n, label], i) => <div key={label} style={{ animationDelay: `${i * 90}ms` }}><strong>{n}</strong><small>{label}</small></div>)}
      </div>
      {!!care?.coordinators.length && <p className="glance-note">{t.glanceWorking}: {care.coordinators.join(', ')}</p>}
    </>
  )
}

function Schemes({ glance }: { glance: Glance }) {
  const { t } = useApp()
  if (!glance.schemes?.length) return <p className="glance-empty">{t.glanceNoSchemes}</p>
  return (
    <>
      {!!glance.total_inr && <div className="glance-total"><small>{t.glanceTotal}</small><strong>₹{glance.total_inr.toLocaleString('en-IN')}</strong></div>}
      <ul className="glance-rows">
        {glance.schemes.map((s, i) => (
          <li key={s.name} style={{ animationDelay: `${i * 80}ms` }}>
            <span className="glance-title">{s.name}</span>
            <small>{s.benefit}</small>
          </li>
        ))}
      </ul>
      {!!glance.possible && <p className="glance-note">{glance.possible} {t.glancePossible}</p>}
    </>
  )
}

export function GlancePanel({ glance, onStep, onClose, onOpen }: Props) {
  const { t } = useApp()
  const titles: Record<Glance['kind'], string> = {
    reminders: t.glanceReminders, visits: t.glanceVisits, cycle: t.glanceCycle, care: t.glanceCare, benefits: t.glanceBenefits, today: t.glanceToday, checkups: t.glanceCheckups,
  }
  const reminders = glance.reminders ?? []
  return (
    <section className="insight glance" aria-label={titles[glance.kind]}>
      <header className="insight-head">
        <div>
          <span className="eyebrow">{t.glanceEyebrow}</span>
          <h3>{titles[glance.kind]}</h3>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label={t.insightClose}><X size={18} /></button>
      </header>
      {glance.kind === 'reminders' && <><DayTrack reminders={reminders.filter((r) => r.today)} /><ReminderRows reminders={reminders} /></>}
      {glance.kind === 'visits' && <VisitTiles visits={glance.visits ?? []} />}
      {glance.kind === 'cycle' && <CycleRing glance={glance} />}
      {glance.kind === 'care' && <CareStats glance={glance} />}
      {glance.kind === 'benefits' && <Schemes glance={glance} />}
      {glance.kind === 'checkups' && (glance.checkups?.length ? (
        <>
          <p className="glance-note">{t.glanceForAge.replace('{age}', String(glance.age ?? ''))}</p>
          <ul className="glance-rows">
            {glance.checkups.map((c, i) => (
              <li key={c.name} style={{ animationDelay: `${i * 80}ms` }}>
                <span className="glance-title">{c.name}</span>
                <button className="glance-chip wait glance-do" onClick={() => onStep(c.say)}>{t.glanceBook}</button>
                <small>{c.when}</small>
              </li>
            ))}
          </ul>
          {glance.source && <p className="tiny">{glance.source}</p>}
        </>
      ) : <p className="glance-empty">{t.glanceNoAge}</p>)}
      {glance.kind === 'today' && (
        <>
          <h4>{t.glanceReminders}</h4>
          <DayTrack reminders={reminders} />
          <ReminderRows reminders={reminders} />
          <h4>{t.glanceVisits}</h4>
          <VisitTiles visits={glance.visits ?? []} />
          {glance.cycle && glance.cycle.status !== 'empty' && <><h4>{t.glanceCycle}</h4><CycleRing glance={glance} /></>}
        </>
      )}
      <h4>{t.insightNext}</h4>
      <div className="insight-steps">
        {glance.steps.map((step) => <button key={step.label} className="btn sm" onClick={() => onStep(step.say)}>{step.label}</button>)}
        {glance.screen && <button className="btn sm ghost" onClick={() => onOpen(glance.screen!)}>{t.glanceOpenPage} <ArrowUpRight size={14} /></button>}
      </div>
      {glance.screen && <p className="tiny">{t.glanceSayOpen}</p>}
    </section>
  )
}
