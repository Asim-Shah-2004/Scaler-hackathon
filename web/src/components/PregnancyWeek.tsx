import { Baby, ChevronLeft, ChevronRight, Mic, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { fmt } from '../lib/i18n'
import type { Pregnancy } from '../lib/types'
import { useApp } from '../state'

export function PregnancyWeek({ onAsk }: { onAsk: (week: number) => void }) {
  const { t, profile } = useApp()
  const [data, setData] = useState<Pregnancy | null>(null)
  const [index, setIndex] = useState(0)
  const [signs, setSigns] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!profile?.pregnant || profile.gender === 'male') return
    api.pregnancy().then(found => {
      setData(found)
      const at = found.stage ? found.stages.findIndex(item => item.week === found.stage?.week) : 0
      setIndex(Math.max(0, at))
    }).catch(() => undefined)
  }, [profile?.pregnant, profile?.gender, profile?.due_date])
  if (!data?.pregnant) return null
  const stage = data.stages[index]
  const now = data.stage?.week === stage.week
  return <article className="preg-week">
    <header>
      <button className="icon-btn" type="button" disabled={index === 0} onClick={() => setIndex(index - 1)} aria-label={t.pregEarlier}><ChevronLeft size={18} /></button>
      <button type="button" className="preg-title" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Baby size={18} />
        <span><strong>{fmt(t.pregWeek, { n: String(now && data.week ? data.week : stage.week) })}</strong><small>{now ? t.pregThisWeek : fmt(t.pregSize, { fruit: stage.fruit })}</small></span>
      </button>
      <button className="icon-btn" type="button" disabled={index === data.stages.length - 1} onClick={() => setIndex(index + 1)} aria-label={t.pregLater}><ChevronRight size={18} /></button>
    </header>
    {open && <>
    <div className="preg-size"><span>{fmt(t.pregSize, { fruit: stage.fruit })}</span><span>{stage.length_cm} cm{stage.weight_g ? ` · ${stage.weight_g} g` : ''}</span></div>
    <p><b>{t.pregBaby}</b> {stage.baby}</p>
    <p><b>{t.pregBody}</b> {stage.body}</p>
    <ul>{stage.todo.map(item => <li key={item}>{item}</li>)}</ul>
    {!data.week && <small className="preg-hint">{t.pregNoDate}</small>}
    <footer>
      <button type="button" onClick={() => onAsk(stage.week)}><Mic size={16} />{t.pregAsk}</button>
      <button type="button" aria-expanded={signs} onClick={() => setSigns(!signs)}><TriangleAlert size={16} />{t.pregDanger}</button>
    </footer>
    {signs && <ul className="preg-danger">{data.danger_signs.map(item => <li key={item}>{item}</li>)}</ul>}
    </>}
  </article>
}
