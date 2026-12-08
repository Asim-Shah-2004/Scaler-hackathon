import { AlarmClock, CalendarCheck2, CalendarHeart, HeartHandshake, House, MapPinned, PencilLine, Scan, UserRound, type LucideIcon } from 'lucide-react'
import { Wordmark } from './Brand'
import { Orb } from './Orb'
import { useApp, type Route } from '../state'

export function Sidebar() {
  const { t, route, go, open, profile } = useApp()
  const items: [Route, LucideIcon, string][] = [
    ['home', House, t.navHome],
    ['visits', CalendarCheck2, t.toolVisits],
    ['reminders', AlarmClock, t.toolReminders],
    ['cycle', CalendarHeart, t.toolCycle],
    ['care', HeartHandshake, t.toolCareTeam],
    ['clinics', MapPinned, t.featureClinicsLabel],
    ['workspace', Scan, t.careWorkspace],
    ['profile', UserRound, t.toolProfile],
  ]
  return (
    <aside className="sidebar">
      <Wordmark />
      <button className="side-talk" onClick={() => open({ kind: 'voice' })}>
        <Orb size={44} still />
        <span>
          <span className="strong" style={{ display: 'block' }}>{t.talkTo}</span>
          <span className="tiny">{t.heroBody}</span>
        </span>
      </button>
      <button className="side-link" onClick={() => open({ kind: 'chat' })}>
        <PencilLine size={18} /> {t.preferType}
      </button>
      <nav className="side-nav">
        {items.filter(([key]) => key !== 'cycle' || profile?.gender !== 'male').map(([key, Icon, label]) => (
          <button key={key} className={`side-link ${route === key ? 'on' : ''}`} onClick={() => go(key)} aria-current={route === key}>
            <Icon size={18} /> {label}
          </button>
        ))}
      </nav>
    </aside>
  )
}
