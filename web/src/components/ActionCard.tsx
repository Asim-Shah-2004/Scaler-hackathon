import {
  AlarmClock,
  CalendarCheck2,
  Check,
  RotateCcw,
  Droplet,
  Info,
  LoaderCircle,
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
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { haptic } from '../lib/haptics'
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

export function ActionCard({ card: given, onDecide, compact = false }: { card: Card; onDecide?: Decide; compact?: boolean }) {
  const { t, language, home, refresh, toast } = useApp()
  const [card, setCard] = useState(given)
  useEffect(() => setCard(given), [given])
  const change = async (work: Promise<Card>, message: string) => {
    const next = await work.catch(() => null)
    if (!next) return
    haptic.press()
    setCard(next)
    toast(message)
    refresh().catch(() => undefined)
  }
  const [busy, setBusy] = useState<'confirm' | 'dismiss' | null>(null)
  const [open, setOpen] = useState(!compact)
  const lines = open ? card.lines : card.lines.slice(0, 3)
  const clinic = card.result?.clinic_request === true
  const visit = clinic ? home?.appointments.find(item => item.id === card.result?.appointment_id) : undefined
  const more = !open && (card.lines.length > 3 || Boolean(card.options?.length) || Boolean(card.consent))
  const Icon = ICONS[card.type] ?? Info
  const tone = card.type === 'emergency' ? 'clay' : card.status === 'proposed' ? '' : 'meadow'
  const date = (iso: string) => when(iso, language)
  const decide = async (decision: 'confirm' | 'dismiss') => {
    if (!onDecide) return
    setBusy(decision)
    await onDecide(card, decision)
      .then(() => (decision === 'confirm' ? haptic.success() : undefined))
      .finally(() => setBusy(null))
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
        {card.status === 'confirmed' && <span className="pill-tag">
          {clinic && visit?.status !== 'confirmed' && visit?.status !== 'requested' ? <LoaderCircle size={13} /> : <Check size={13} />}
          {clinic ? (visit?.status === 'confirmed' ? t.clinicConfirmed : visit?.status === 'requested' ? t.clinicUnconfirmed : t.clinicCalling) : t.saved}
        </span>}
        {card.status === 'dismissed' && <span className="pill-tag sand"><X size={13} /> {t.cancelled}</span>}
        {card.status === 'undone' && <span className="pill-tag sand"><RotateCcw size={13} /> {t.undone}</span>}
      </div>
      {card.type === 'info' && (
        <ul style={{ margin: '12px 0 0 18px', fontSize: 14, lineHeight: 1.6 }}>
          {lines.map((line, i) => (
            <li key={i}>{String(line.v)}</li>
          ))}
        </ul>
      )}
      {card.type !== 'info' && lines.length > 0 && (
        <dl>
          {lines.map((line) => (
            <div key={line.k} style={{ display: 'contents' }}>
              <dt>{lineLabel(t, line.k)}</dt>
              <dd>{lineValue(t, line.k, line.v, date)}</dd>
            </div>
          ))}
        </dl>
      )}
      {open && card.options && card.status === 'proposed' && (
        <div className="stack" style={{ gap: 6, marginTop: 12 }}>
          {card.options.map((text) => (
            <div key={text} className="row small" style={{ gap: 8 }}>
              <span className="dot" />
              {option(t, text)}
            </div>
          ))}
        </div>
      )}
      {open && card.consent && card.status === 'proposed' && (
        <p className="small" style={{ marginTop: 12 }}>
          {t.consent}
        </p>
      )}
      {more && (
        <button className="link" style={{ marginTop: 10, fontSize: 13 }} onClick={() => setOpen(true)}>
          {t.details}
        </button>
      )}
      {card.helplines?.map((line) => (
        <a key={line.number} className="helpline" href={`tel:${line.number}`}>
          <span>{line.label}</span>
          <span className="row" style={{ gap: 6, color: 'var(--clay)' }}>
            <PhoneCall size={17} /> {line.number}
          </span>
        </a>
      ))}
      {card.type === 'appointment' && !clinic && Boolean(card.slots?.length) && ['proposed', 'confirmed'].includes(card.status) && (
        <div style={{ marginTop: 12 }}>
          <div className="tiny" style={{ marginBottom: 6 }}>{t.otherTimes}</div>
          <div className="slot-chips">
            {card.slots!.map((slot) => (
              <button key={slot} className="chip sm" onClick={() => change(api.changeSlot(card.id, slot), t.rescheduled)}>
                {date(slot)}
              </button>
            ))}
          </div>
        </div>
      )}
      {card.status === 'confirmed' && card.type !== 'profile' && (
        <button className="link undo-link" onClick={() => change(api.decide(card.id, 'undo'), t.undone)}>
          <RotateCcw size={14} /> {t.undo}
        </button>
      )}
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
