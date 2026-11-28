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
import { when } from '../lib/format'
import { cardLabel, cardTitle, lineLabel, lineValue, option } from '../lib/labels'
import type { Card, CardType } from '../lib/types'
import { useApp } from '../state'

const ICONS: Record<CardType, LucideIcon> = {
  concern: Stethoscope,
  appointment: CalendarCheck2,
  reminder: AlarmClock,
  period: Droplet,
  barrier: Waypoints,
  callback: PhoneOutgoing,
  referral: MapPinned,
  info: Info,
  emergency: ShieldAlert,
  profile: UserRoundCheck,
}

type Decide = (card: Card, decision: 'confirm' | 'dismiss') => Promise<void>

export function ActionCard({ card, onDecide, compact = false }: { card: Card; onDecide?: Decide; compact?: boolean }) {
  const { t, language } = useApp()
  const [busy, setBusy] = useState<'confirm' | 'dismiss' | null>(null)
  const Icon = ICONS[card.type] ?? Info
  const tone = card.type === 'emergency' ? 'clay' : card.status === 'proposed' ? '' : 'meadow'
  const date = (iso: string) => when(iso, language)
  const decide = async (decision: 'confirm' | 'dismiss') => {
    if (!onDecide) return
    setBusy(decision)
    await onDecide(card, decision).finally(() => setBusy(null))
  }
  return (
    <div className={`action-card ${tone}`}>
      <div className="row">
        <span className="glyph-sm" style={card.type === 'emergency' ? { background: '#fff', color: 'var(--clay)' } : undefined}>
          <Icon size={18} />
        </span>
        <div className="grow">
          <div className="eyebrow" style={{ fontSize: 10.5 }}>
            {cardLabel(t, card.type)}
          </div>
          <div className="strong">{cardTitle(t, card.type, card.title)}</div>
        </div>
        {card.status === 'confirmed' && <span className="pill-tag"><Check size={13} /> {t.saved}</span>}
        {card.status === 'dismissed' && <span className="pill-tag sand"><X size={13} /> {t.cancelled}</span>}
      </div>
      {!compact && card.type === 'info' && (
        <ul style={{ margin: '12px 0 0 18px', fontSize: 14, lineHeight: 1.6 }}>
          {card.lines.map((line, i) => (
            <li key={i}>{String(line.v)}</li>
          ))}
        </ul>
      )}
      {!compact && card.type !== 'info' && card.lines.length > 0 && (
        <dl>
          {card.lines.map((line) => (
            <div key={line.k} style={{ display: 'contents' }}>
              <dt>{lineLabel(t, line.k)}</dt>
              <dd>{lineValue(t, line.k, line.v, date)}</dd>
            </div>
          ))}
        </dl>
      )}
      {!compact && card.options && card.status === 'proposed' && (
        <div className="stack" style={{ gap: 6, marginTop: 12 }}>
          {card.options.map((text) => (
            <div key={text} className="row small" style={{ gap: 8 }}>
              <span className="dot" />
              {option(t, text)}
            </div>
          ))}
        </div>
      )}
      {!compact && card.consent && card.status === 'proposed' && (
        <p className="small" style={{ marginTop: 12 }}>
          {t.consent}
        </p>
      )}
      {card.helplines?.map((line) => (
        <a key={line.number} className="helpline" href={`tel:${line.number}`}>
          <span>{line.label}</span>
          <span className="row" style={{ gap: 6, color: 'var(--clay)' }}>
            <PhoneCall size={17} /> {line.number}
          </span>
        </a>
      ))}
      {card.status === 'proposed' && card.needs_confirm && onDecide && (
        <div className="actions">
          <button className="btn soft" disabled={Boolean(busy)} onClick={() => decide('dismiss')}>
            {busy === 'dismiss' ? <span className="spinner dark" /> : t.notNow}
          </button>
          <button className="btn" disabled={Boolean(busy)} onClick={() => decide('confirm')}>
            {busy === 'confirm' ? <span className="spinner" /> : t.confirm}
          </button>
        </div>
      )}
    </div>
  )
}
