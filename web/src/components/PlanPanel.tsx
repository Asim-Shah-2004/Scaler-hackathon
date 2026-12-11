import { Check, Copy, Download, Utensils } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { saveBrief } from '../lib/briefPdf'
import { buildPlanPdf, statusLabel } from '../lib/planPdf'
import type { CarePlan } from '../lib/types'
import { useApp } from '../state'

export function PlanPanel({ plan, onPlan, onMeals }: { plan: CarePlan; onPlan: (plan: CarePlan) => void; onMeals: () => void }) {
  const { t, profile } = useApp()
  const [copied, setCopied] = useState(false)
  const sent = useRef<string>('')
  const done = plan.steps.filter((step) => step.status === 'done' || step.status === 'ready').length
  const message = plan.steps.find((step) => step.kind === 'message')

  useEffect(() => {
    if (sent.current === plan.id || !plan.steps.some((step) => step.status === 'sending')) return
    sent.current = plan.id
    void buildPlanPdf(plan, t, profile?.name ?? '')
      .then((pdf) => api.savePlanPdf(plan.id, pdf.output('blob')))
      .then(({ plan: updated }) => onPlan(updated))
      .catch(() => onPlan({ ...plan, steps: plan.steps.map((step) => (step.status === 'sending' ? { ...step, status: 'failed' } : step)) }))
  }, [plan, t, profile?.name, onPlan])

  return (
    <section className="plan" aria-label={plan.goal}>
      <header className="plan-head">
        <div>
          <span className="eyebrow">{t.planEyebrow}</span>
          <h3>{plan.goal}</h3>
        </div>
        <span className="plan-count">{t.planProgress.replace('{done}', String(done)).replace('{total}', String(plan.steps.length))}</span>
      </header>
      <ol className="plan-steps">
        {plan.steps.map((step, i) => (
          <li key={step.kind + i} className={`plan-step k-${step.kind} s-${step.status}`} style={{ animationDelay: `${i * 450}ms` }}>
            <span className="plan-dot">{step.status === 'done' || step.status === 'ready' ? <Check size={16} /> : null}</span>
            <div>
              <strong>{step.title}</strong>
              {step.kind !== 'message' && <p>{step.outcome}</p>}
            </div>
            <em>{statusLabel(step, t)}</em>
          </li>
        ))}
      </ol>
      {message?.draft && (
        <blockquote className="plan-message">
          “{message.draft}”
          <button className="btn ghost sm" onClick={() => void navigator.clipboard?.writeText(message.draft ?? '').then(() => setCopied(true))}>
            {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? t.planCopied : t.planCopyMessage}
          </button>
        </blockquote>
      )}
      <div className="plan-actions">
        <button className="btn sm" onClick={() => void buildPlanPdf(plan, t, profile?.name ?? '').then((pdf) => saveBrief(pdf, 'sakhi-care-plan.pdf'))}>
          <Download size={15} /> {t.planDownload}
        </button>
        {plan.steps.some((step) => step.kind === 'meal') && <button className="btn ghost sm" onClick={onMeals}><Utensils size={15} /> {t.planMeals}</button>}
      </div>
    </section>
  )
}
