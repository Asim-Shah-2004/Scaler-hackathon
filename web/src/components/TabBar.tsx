import { CalendarHeart, HeartPulse, House, Mic, UserRound } from 'lucide-react'
import type { ReactNode } from 'react'
import { useApp } from '../state'

export type Tab = 'home' | 'care' | 'cycle' | 'me'

function TabButton({ active, icon, label, onClick }: { active: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button className={`tab ${active ? 'active' : ''}`} onClick={onClick} aria-current={active}>
      {icon}
      <span>{label}</span>
    </button>
  )
}

export function TabBar({ tab, onTab }: { tab: Tab; onTab: (tab: Tab) => void }) {
  const { t, openTalk } = useApp()
  return (
    <nav className="tabbar">
      <TabButton active={tab === 'home'} icon={<House size={22} />} label={t.home} onClick={() => onTab('home')} />
      <TabButton active={tab === 'care'} icon={<HeartPulse size={22} />} label={t.care} onClick={() => onTab('care')} />
      <button className="tab-mic" onClick={() => openTalk()} aria-label={t.tapToSpeak}>
        <Mic size={26} strokeWidth={2.3} />
      </button>
      <TabButton active={tab === 'cycle'} icon={<CalendarHeart size={22} />} label={t.cycle} onClick={() => onTab('cycle')} />
      <TabButton active={tab === 'me'} icon={<UserRound size={22} />} label={t.me} onClick={() => onTab('me')} />
    </nav>
  )
}
