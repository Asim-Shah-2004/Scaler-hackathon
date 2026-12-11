import { Check, X } from 'lucide-react'
import type { Visual } from '../lib/types'
import { useApp } from '../state'

export function VisualPanel({ visual, onStep, onClose }: { visual: Visual; onStep: (say: string) => void; onClose: () => void }) {
  const { t } = useApp()
  const style = visual.style
  return (
    <section className={`insight visual visual-${style}`} aria-label={visual.title}>
      <header className="insight-head">
        <div>
          <span className="eyebrow">{t.visualEyebrow}</span>
          <h3>{visual.title}</h3>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label={t.insightClose}><X size={18} /></button>
      </header>
      {visual.intro && <p className="insight-line">{visual.intro}</p>}
      {style === 'bars' && (
        <div className="insight-stats">
          {visual.items.map((item, i) => (
            <div key={item.label} className="insight-stat" style={{ animationDelay: `${i * 120}ms` }}>
              <strong>{item.value ?? ''}</strong>
              <span>{item.label}</span>
              {item.share != null && <i className="insight-bar"><b style={{ width: `${item.share}%` }} /></i>}
              {item.note && <small>{item.note}</small>}
            </div>
          ))}
        </div>
      )}
      {style === 'steps' && (
        <ol className="visual-steps">
          {visual.items.map((item, i) => (
            <li key={item.label} style={{ animationDelay: `${i * 120}ms` }}>
              <b>{i + 1}</b>
              <div><span>{item.label}</span>{item.note && <small>{item.note}</small>}</div>
            </li>
          ))}
        </ol>
      )}
      {style === 'compare' && (
        <div className="visual-compare" style={{ gridTemplateColumns: `repeat(${Math.min(3, visual.items.length)}, 1fr)` }}>
          {visual.items.slice(0, 3).map((item, i) => (
            <div key={item.label} style={{ animationDelay: `${i * 120}ms` }}>
              <span>{item.label}</span>
              {item.value && <strong>{item.value}</strong>}
              {item.note && <small>{item.note}</small>}
            </div>
          ))}
        </div>
      )}
      {style === 'checklist' && (
        <ul className="visual-check">
          {visual.items.map((item, i) => (
            <li key={item.label} style={{ animationDelay: `${i * 100}ms` }}>
              <i><Check size={14} /></i>
              <div><span>{item.label}</span>{item.note && <small>{item.note}</small>}</div>
            </li>
          ))}
        </ul>
      )}
      {style === 'facts' && (
        <div className="visual-facts">
          {visual.items.map((item, i) => (
            <div key={item.label} style={{ animationDelay: `${i * 110}ms` }}>
              {item.value && <strong>{item.value}</strong>}
              <span>{item.label}</span>
              {item.note && <small>{item.note}</small>}
            </div>
          ))}
        </div>
      )}
      {!!visual.next.length && (
        <>
          <h4>{t.insightNext}</h4>
          <div className="insight-steps">
            {visual.next.map((step) => <button key={step.label} className="btn sm" onClick={() => onStep(step.say)}>{step.label}</button>)}
          </div>
        </>
      )}
      {visual.source && <p className="tiny">{visual.source}</p>}
    </section>
  )
}
