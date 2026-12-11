import { useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import type { CarePath } from '../lib/types'
import { useApp } from '../state'
import { PoseFigure } from './PoseFigure'

type Tab = 'remedies' | 'food' | 'yoga' | 'doctor'

const SPECIALTY: Record<string, string> = {
  gynaecology: 'gynaecologist',
  endocrinology: 'endocrinologist',
  obstetrics: 'obstetrician',
  mental_health: 'counsellor',
  general: 'doctor',
}

export function CarePathPanel({ path, onStep, onClose }: { path: CarePath; onStep: (say: string) => void; onClose: () => void }) {
  const { t } = useApp()
  const [tab, setTab] = useState<Tab>(path.focus === 'yoga' ? 'yoga' : path.focus === 'food' ? 'food' : 'remedies')
  const [at, setAt] = useState(0)
  const poses = path.yoga.poses
  const pose = poses[Math.min(at, poses.length - 1)]
  const tabs: [Tab, string][] = [
    ['remedies', t.careRemedies],
    ['food', t.careFood],
    ['yoga', t.careYoga.replace('{minutes}', String(path.yoga.minutes))],
    ['doctor', t.careDoctor],
  ]
  return (
    <section className="insight care-path" aria-label={path.title}>
      <header className="insight-head">
        <div>
          <span className="eyebrow">{t.careEyebrow}</span>
          <h3>{path.title}</h3>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label={t.insightClose}><X size={18} /></button>
      </header>
      <div className="care-tabs" role="tablist">
        {tabs.map(([key, label], i) => (
          <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}>
            <b>{i + 1}</b>{label}
          </button>
        ))}
      </div>
      {tab === 'remedies' && (
        <ul className="visual-check">
          {path.remedies.map((line, i) => <li key={line} style={{ animationDelay: `${i * 90}ms` }}><i>{i + 1}</i><div><span>{line}</span></div></li>)}
        </ul>
      )}
      {tab === 'food' && (
        <div className="care-food">
          <div className="care-eat">
            <h4>{t.careEat}</h4>
            {path.eat.map((line) => <span key={line}>{line}</span>)}
          </div>
          <div className="care-limit">
            <h4>{t.careLimit}</h4>
            {path.limit.map((line) => <span key={line}>{line}</span>)}
          </div>
        </div>
      )}
      {tab === 'yoga' && pose && (
        <div className="care-yoga">
          <div className="yoga-track">
            {poses.map((p, i) => <button key={p.id} className={i === at ? 'on' : i < at ? 'done' : ''} onClick={() => setAt(i)} aria-label={p.name} />)}
          </div>
          <div className="yoga-card" key={pose.id}>
            <div className="yoga-figure"><PoseFigure pose={pose.id} size={190} /></div>
            <div className="yoga-title">
              <strong>{pose.name}</strong>
              <small>{pose.sanskrit} · {pose.hold}</small>
            </div>
            <p className="yoga-benefit">{pose.benefit}</p>
            <ol className="yoga-steps">{pose.steps.map((s) => <li key={s}>{s}</li>)}</ol>
            {pose.caution && <p className="yoga-caution">{pose.caution}</p>}
          </div>
          <div className="yoga-nav">
            <button className="icon-btn" disabled={at === 0} onClick={() => setAt(at - 1)} aria-label={t.careBack}><ChevronLeft size={18} /></button>
            <span>{t.carePoseOf.replace('{n}', String(at + 1)).replace('{total}', String(poses.length))}</span>
            <button className="icon-btn" disabled={at >= poses.length - 1} onClick={() => setAt(at + 1)} aria-label={t.careNext}><ChevronRight size={18} /></button>
          </div>
          {!!path.yoga.skipped.length && path.yoga.why_skipped && (
            <p className="tiny">{t.careSkipped.replace('{why}', path.yoga.why_skipped).replace('{poses}', path.yoga.skipped.join(', '))}</p>
          )}
        </div>
      )}
      {tab === 'doctor' && (
        <>
          <p className="insight-line">{t.careDoctorIntro}</p>
          <ul className="visual-check care-flags">
            {path.doctor_if.map((line, i) => <li key={line} style={{ animationDelay: `${i * 90}ms` }}><i>!</i><div><span>{line}</span></div></li>)}
          </ul>
        </>
      )}
      <div className="insight-steps">
        <button className="btn sm" onClick={() => onStep(t.careSayYoga)}>{t.careRemind}</button>
        {tab !== 'food' && <button className="btn sm ghost" onClick={() => onStep(t.careSayMeals)}>{t.careMeals}</button>}
        <button className="btn sm ghost" onClick={() => onStep(t.careSayDoctor.replace('{who}', SPECIALTY[path.specialty] ?? 'doctor'))}>{t.careFindDoctor}</button>
      </div>
    </section>
  )
}
