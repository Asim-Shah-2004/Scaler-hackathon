import { BookOpen, Box, Building2, CalendarCheck2, CalendarHeart, ClipboardList, Clock3, FileScan, Grid2X2, HeartHandshake, Salad, Stethoscope, UserRound } from 'lucide-react'
import type { Strings } from '../lib/i18n'
import { Sheet } from './Sheet'
import type { TourStep } from './Tour'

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
export const primaryFeatureCount = 4

function visibleFeatures(showCycle: boolean) {
  return features.filter(([id]) => showCycle || id !== "cycle")
}

export function featureSteps(t: Strings, showCycle: boolean): TourStep[] {
  return visibleFeatures(showCycle).map(([id, , title, body]) => ({ target: `feature-${id}`, title: t[title], body: t[body] }))
}

export function FeatureHub({ t, showCycle, more, onMore, onOpen, onTour }: {
  t: Strings
  showCycle: boolean
  more: boolean
  onMore: (open: boolean) => void
  onOpen: (feature: Feature) => void
  onTour: () => void
}) {
  const available = visibleFeatures(showCycle)
  const renderChip = ([id, Icon, title]: typeof features[number]) => (
    <button type="button" key={id} data-feature={id} data-tour={`feature-${id}`} onClick={() => onOpen(id)}>
      <span className="feature-icon"><Icon size={16} aria-hidden /></span>{t[title]}
    </button>
  )

  return <section className="feature-hub" aria-label={t.featureTitle}>
    <h2>{t.featureTitle}</h2>
    <div className="feature-chips">
      {available.slice(0, primaryFeatureCount).map(renderChip)}
      <button type="button" onClick={() => onMore(true)} aria-haspopup="dialog" aria-expanded={more}>
        <span className="feature-icon"><Grid2X2 size={15} aria-hidden /></span>{t.featureMore}
      </button>
    </div>
    <button type="button" className="feature-guide-link" onClick={onTour}>{t.featureTour}</button>
    <Sheet open={more} onClose={() => onMore(false)} label={t.featureMore}>
      <div className="feature-chips feature-sheet-chips">
        {available.slice(primaryFeatureCount).map(renderChip)}
      </div>
    </Sheet>
  </section>
}
