import { ArrowLeft, House } from 'lucide-react'
import type { ReactNode } from 'react'
import { useApp } from '../state'

export function TopBar({ title, right }: { title?: string; right?: ReactNode }) {
  const { go, back, t } = useApp()
  return (
    <div className="topbar">
      <button className="icon-btn back" onClick={back} aria-label={t.back}>
        <ArrowLeft size={22} />
      </button>
      <div className="grow subtitle">{title}</div>
      {right}
      <button className="icon-btn" type="button" onClick={() => go('home')} aria-label={t.navHome}><House size={19} /></button>
    </div>
  )
}

export function PageHead({ eyebrow, title }: { eyebrow?: string; title: string }) {
  return (
    <div style={{ margin: '16px 0 24px' }} data-tour="page">
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h1 className="display" style={{ fontSize: 28, margin: eyebrow ? '8px 0 0' : 0 }}>
        {title}
      </h1>
    </div>
  )
}
