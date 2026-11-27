import {
  AlarmClock,
  CalendarCheck2,
  Check,
  Droplet,
  Info,
  MapPinned,
  PhoneCall,
  PhoneOutgoing,
  ShieldAlert,
  Stethoscope,
  UserRoundCheck,
  Waypoints,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { label, when } from '../lib/format'
import type { Card, CardType } from '../lib/types'
import { useApp } from '../state'

const LOOK: Record<CardType, { icon: LucideIcon; tone: string; en: string; hi: string }> = {
  concern: { icon: Stethoscope, tone: 'lilac', en: 'Health concern', hi: 'सेहत की परेशानी' },
  appointment: { icon: CalendarCheck2, tone: 'sky', en: 'Appointment', hi: 'अपॉइंटमेंट' },
  reminder: { icon: AlarmClock, tone: 'peach', en: 'Reminder', hi: 'रिमाइंडर' },
  period: { icon: Droplet, tone: 'peach', en: 'Period log', hi: 'पीरियड' },
  barrier: { icon: Waypoints, tone: 'butter', en: 'What is stopping you', hi: 'क्या रुकावट है' },
  callback: { icon: PhoneOutgoing, tone: 'sage', en: 'Coordinator call', hi: 'कोऑर्डिनेटर कॉल' },
  referral: { icon: MapPinned, tone: 'sky', en: 'Nearer facility', hi: 'नज़दीकी अस्पताल' },
  info: { icon: Info, tone: 'sage', en: 'Good to know', hi: 'जानकारी' },
  emergency: { icon: ShieldAlert, tone: 'danger', en: 'Get help now', hi: 'तुरंत मदद' },
  profile: { icon: UserRoundCheck, tone: 'sage', en: 'Profile saved', hi: 'प्रोफ़ाइल सेव' },
}

const DATE_KEYS = new Set(['when', 'started'])

function value(k: string, v: Card['lines'][number]['v'], language: string): string {
  if (DATE_KEYS.has(k) && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return when(v, language)
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  return label(String(v))
}

export function ActionCard({ card, onDecide }: { card: Card; onDecide?: (card: Card, d: 'confirm' | 'dismiss') => Promise<void> }) {
  const { t, language } = useApp()
  const [busy, setBusy] = useState<'confirm' | 'dismiss' | null>(null)
  const look = LOOK[card.type] ?? LOOK.info
  const Icon = look.icon
  const hindi = language === 'hi-IN' || language === 'mr-IN'
  const points = card.type === 'info'
  const decide = async (decision: 'confirm' | 'dismiss') => {
    if (!onDecide) return
    setBusy(decision)
    await onDecide(card, decision).finally(() => setBusy(null))
  }
  return (
    <div className={`action-card box ${look.tone}`}>
      <div className="row">
        <span className="disc">
          <Icon size={18} />
        </span>
        <div className="grow">
          <div className="tiny muted" style={{ fontWeight: 700, textTransform: 'uppercase' }}>
            {hindi ? look.hi : look.en}
          </div>
          <div className="h3">{card.title}</div>
        </div>
      </div>
      {points ? (
        <ul style={{ margin: '10px 0 0 18px', fontSize: 14, lineHeight: 1.5 }}>
          {card.lines.map((line, i) => (
            <li key={i}>{String(line.v)}</li>
          ))}
        </ul>
      ) : (
        card.lines.length > 0 && (
          <dl className="lines">
            {card.lines.map((line) => (
              <div key={line.k} style={{ display: 'contents' }}>
                <dt>{label(line.k)}</dt>
                <dd>{value(line.k, line.v, language)}</dd>
              </div>
            ))}
          </dl>
        )
      )}
      {card.options && card.status === 'proposed' && (
        <div className="col" style={{ gap: 6, marginTop: 10 }}>
          {card.options.map((option) => (
            <span key={option} className="tag" style={{ justifyContent: 'flex-start', height: 'auto', padding: '7px 12px' }}>
              <span className="dot" style={{ background: 'var(--ok)' }} />
              {option}
            </span>
          ))}
        </div>
      )}
      {card.consent && card.status === 'proposed' && (
        <p className="small" style={{ marginTop: 10, fontWeight: 600 }}>
          {card.consent}
        </p>
      )}
      {card.helplines?.map((line) => (
        <a key={line.number} className="helpline" href={`tel:${line.number}`}>
          <span>{line.label}</span>
          <span className="row" style={{ gap: 6, color: 'var(--red)' }}>
            <PhoneCall size={18} /> {line.number}
          </span>
        </a>
      ))}
      {card.status === 'proposed' && card.needs_confirm && onDecide && (
        <div className="actions">
          <button className="pill soft" disabled={Boolean(busy)} onClick={() => decide('dismiss')}>
            {busy === 'dismiss' ? <span className="spinner dark" /> : t.notNow}
          </button>
          <button className="pill" disabled={Boolean(busy)} onClick={() => decide('confirm')}>
            {busy === 'confirm' ? <span className="spinner" /> : t.confirm}
          </button>
        </div>
      )}
      {card.status === 'confirmed' && (
        <div className="status-badge" style={{ color: 'var(--ok)' }}>
          <Check size={16} /> {t.confirmed}
        </div>
      )}
      {card.status === 'dismissed' && (
        <div className="status-badge muted">
          <X size={16} /> {t.dismissed}
        </div>
      )}
    </div>
  )
}
