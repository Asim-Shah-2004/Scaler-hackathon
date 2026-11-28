import { Sprout, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { fmt } from '../lib/i18n'
import { useApp } from '../state'

export const TOUR_TARGETS = ['talk', 'prepared', 'ahead', 'tools', 'hide'] as const
export type TourTarget = (typeof TOUR_TARGETS)[number]

export function Tour({ onDone }: { onDone: () => void }) {
  const { t } = useApp()
  const [step, setStep] = useState(0)
  const steps = [
    [t.tour1Title, t.tour1Body],
    [t.tour2Title, t.tour2Body],
    [t.tour3Title, t.tour3Body],
    [t.tour4Title, t.tour4Body],
    [t.tour5Title, t.tour5Body],
  ]

  useEffect(() => {
    document.querySelectorAll('.tour-spot').forEach((node) => node.classList.remove('tour-spot'))
    const node = document.querySelector(`[data-tour="${TOUR_TARGETS[step]}"]`)
    node?.classList.add('tour-spot')
    node?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return () => node?.classList.remove('tour-spot')
  }, [step])

  const last = step === steps.length - 1
  return (
    <div className="tour-card" role="dialog" aria-label={steps[step][0]}>
      <div className="row">
        <Sprout size={18} color="var(--forest)" />
        <span className="eyebrow grow" style={{ letterSpacing: '.08em' }}>
          {fmt(t.tourLabel, { n: step + 1, total: steps.length })}
        </span>
        <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={onDone} aria-label={t.skipTour}>
          <X size={18} />
        </button>
      </div>
      <div className="title" style={{ marginTop: 12 }}>
        {steps[step][0]}
      </div>
      <p className="body" style={{ marginTop: 6 }}>
        {steps[step][1]}
      </p>
      <div className="row" style={{ marginTop: 18 }}>
        <button className="btn ghost sm" onClick={onDone}>
          {t.skipTour}
        </button>
        <span className="grow" />
        <button className="btn ghost sm" disabled={step === 0} onClick={() => setStep(step - 1)}>
          {t.back}
        </button>
        <button className="btn sm" onClick={() => (last ? onDone() : setStep(step + 1))}>
          {last ? t.finishTour : t.next}
        </button>
      </div>
    </div>
  )
}
