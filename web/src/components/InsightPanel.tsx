import { X } from 'lucide-react'
import type { Insight } from '../lib/types'
import { useApp } from '../state'

export function InsightPanel({ insight, onStep, onClose }: { insight: Insight; onStep: (say: string) => void; onClose: () => void }) {
  const { t } = useApp()
  return (
    <section className="insight" aria-label={insight.title}>
      <header className="insight-head">
        <div>
          <span className="eyebrow">{t.insightIndia}</span>
          <h3>{insight.title}</h3>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label={t.insightClose}><X size={18} /></button>
      </header>
      <p className="insight-line">{insight.line}</p>
      <div className="insight-stats">
        {insight.stats.map((stat, i) => (
          <div key={stat.label} className="insight-stat" style={{ animationDelay: `${i * 120}ms` }}>
            <strong>{stat.value}</strong>
            <span>{stat.label}</span>
            <i className="insight-bar"><b style={{ width: `${Math.min(100, stat.share)}%` }} /></i>
            <a className="insight-src" href={stat.url} target="_blank" rel="noreferrer">{stat.source} ↗</a>
          </div>
        ))}
      </div>
      <h4>{t.insightAsks}</h4>
      <ol className="insight-asks">
        {insight.asks.map((ask) => <li key={ask}><button onClick={() => onStep(ask)}>{ask}</button></li>)}
      </ol>
      <h4>{t.insightSigns}</h4>
      <div className="insight-signs">{insight.signs.map((sign) => <span key={sign}>{sign}</span>)}</div>
      <h4>{t.insightNext}</h4>
      <div className="insight-steps">
        {insight.steps.map((step) => <button key={step.label} className="btn sm" onClick={() => onStep(step.say)}>{step.label}</button>)}
      </div>
      <p className="tiny">{t.insightSources}</p>
    </section>
  )
}
