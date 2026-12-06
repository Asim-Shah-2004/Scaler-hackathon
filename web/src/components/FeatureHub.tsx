import { ArrowLeft, ArrowRight, BookOpen, Box, Building2, CalendarCheck2, CalendarHeart, ClipboardList, Clock3, FileScan, HeartHandshake, Salad, Stethoscope, UserRound, Volume2, X } from 'lucide-react'
import type { Strings } from '../lib/i18n'

const features = [
  ['cycle', CalendarHeart, 'toolCycle', 'featureCycle'],
  ['clinics', Building2, 'featureClinicsLabel', 'featureClinics'],
  ['doctors', Stethoscope, 'firstTaskDoctor', 'featureDoctors'],
  ['reports', FileScan, 'featureReportsLabel', 'featureReports'],
  ['nutrition', Salad, 'nutritionTitle', 'featureNutrition'],
  ['body', Box, 'featureBodyLabel', 'featureBody'],
  ['research', BookOpen, 'careResearch', 'featureResearch'],
  ['summary', ClipboardList, 'featureSummaryLabel', 'featureSummary'],
  ['reminders', Clock3, 'toolReminders', 'featureReminders'],
  ['visits', CalendarCheck2, 'toolVisits', 'featureVisits'],
  ['profile', UserRound, 'toolProfile', 'featureProfile'],
  ['care', HeartHandshake, 'toolCareTeam', 'featureCare'],
] as const

export type Feature = typeof features[number][0]
export const featureCount = features.length

export function featureNarration(index: number, t: Strings) {
  const [, , title, body] = features[index]
  return `${t[title]}. ${t[body]}`
}

export function FeatureHub({ t, index, onIndex, onOpen, onRead }: {
  t: Strings
  index: number | null
  onIndex: (index: number | null) => void
  onOpen: (feature: Feature) => void
  onRead: () => void
}) {
  const current = index === null ? null : features[index]
  return <section className="feature-hub" aria-label={t.featureTitle}>
    <h2>{t.featureTitle}</h2>
    <div className="feature-chips">
      {features.map(([id, Icon, title], position) => <button type="button" key={id} data-feature={id} onClick={() => index === null ? onOpen(id) : onIndex(position)}
        aria-current={position === index ? 'step' : undefined}>
        <Icon size={17} aria-hidden />{t[title]}
      </button>)}
    </div>
    {current && index !== null ? <article className="feature-tour" aria-live="polite">
      <div className="row"><small className="grow">{index + 1} / {features.length}</small><button className="icon-btn" aria-label={t.featureEnd} onClick={() => onIndex(null)}><X size={18} /></button></div>
      <h3>{t[current[2]]}</h3>
      <p>{t[current[3]]}</p>
      <div className="feature-tour-actions">
        <button className="icon-btn" disabled={index === 0} aria-label={t.back} onClick={() => onIndex(index - 1)}><ArrowLeft size={18} /></button>
        <button className="icon-btn" aria-label={t.listen} onClick={onRead}><Volume2 size={18} /></button>
        <button className="btn sm soft" onClick={() => onOpen(current[0])}>{t.featureTry}</button>
        <button className="icon-btn" aria-label={index + 1 === features.length ? t.featureEnd : t.featureNext} onClick={() => onIndex(index + 1 === features.length ? null : index + 1)}><ArrowRight size={18} /></button>
      </div>
    </article> : <button type="button" className="btn ghost sm" onClick={() => onIndex(0)}>{t.featureTour}</button>}
  </section>
}
