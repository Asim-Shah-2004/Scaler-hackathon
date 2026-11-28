import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { useApp } from '../state'

export function TopBar({ title, right }: { title?: string; right?: ReactNode }) {
  const { go, t } = useApp()
  return (
    <div className="topbar">
      <button className="icon-btn back" onClick={() => go('home')} aria-label={t.back}>
        <ArrowLeft size={22} />
      </button>
      <div className="grow subtitle">{title}</div>
      {right}
    </div>
  )
}

export function PageHead({ eyebrow, title }: { eyebrow?: string; title: string }) {
  return (
    <div style={{ margin: '18px 0 20px' }}>
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <div className="display" style={{ fontSize: 28, marginTop: eyebrow ? 6 : 0 }}>
        {title}
      </div>
    </div>
  )
}
