import { Check, MapPin, Phone, Star, X } from 'lucide-react'
import type { CareMatch } from '../lib/types'
import { useApp } from '../state'
import { ProviderMap } from './ProviderMap'

export function MatchPanel({ match, onClose }: { match: CareMatch; onClose: () => void }) {
  const { t } = useApp()
  const best = match.best
  return (
    <section className="insight match" aria-label={best.name}>
      <header className="insight-head">
        <div>
          <span className="eyebrow">{t.matchEyebrow}</span>
          <h3>{best.name}</h3>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label={t.insightClose}><X size={18} /></button>
      </header>
      <p className="insight-line">{best.address}</p>
      <div className="match-meta">
        {best.rating != null && <span><Star size={13} /> {best.rating} · {best.rating_count ?? 0}</span>}
        {best.distance_km != null && <span><MapPin size={13} /> {best.distance_km} {t.matchKm}</span>}
      </div>
      <div className="match-map">
        <ProviderMap entries={match.listings} current={best} onSelect={() => undefined} />
      </div>
      <div className="match-actions">
        {best.phone && <a className="btn sm" href={`tel:${best.phone.replace(/\s/g, '')}`}><Phone size={14} /> {t.matchCall}</a>}
        {best.maps_url && <a className="btn sm ghost" href={best.maps_url} target="_blank" rel="noreferrer"><MapPin size={14} /> {t.matchMap}</a>}
      </div>
      <h4>{t.matchWhy}</h4>
      <ul className="visual-check">
        {match.reasons.map((reason, i) => (
          <li key={reason} style={{ animationDelay: `${i * 100}ms` }}><i><Check size={14} /></i><div><span>{reason}</span></div></li>
        ))}
      </ul>
      <h4>{t.matchDone}</h4>
      <ol className="match-steps">
        {match.steps.map((step, i) => (
          <li key={step.title} className={`s-${step.status}`} style={{ animationDelay: `${300 + i * 160}ms` }}>
            <i>{step.status === 'calling' ? '…' : step.status === 'done' ? <Check size={13} /> : '–'}</i>
            <div><span>{step.title}</span>{step.outcome && <small>{step.outcome}</small>}</div>
          </li>
        ))}
      </ol>
      {!!match.others.length && (
        <>
          <h4>{t.matchOthers}</h4>
          <div className="match-others">
            {match.others.map((o) => <span key={o.id}>{o.name}{o.distance_km != null ? ` · ${o.distance_km} ${t.matchKm}` : ''}</span>)}
          </div>
        </>
      )}
    </section>
  )
}
