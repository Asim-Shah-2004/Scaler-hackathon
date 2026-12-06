import type { TourStep } from '../components/Tour'
import type { Strings } from './i18n'
import { read, write } from './storage'
import type { Route } from '../state'

export function homeSteps(t: Strings): TourStep[] {
  return [
    { target: 'talk', title: t.tour1Title, body: t.tour1Body },
    { target: 'prepared', title: t.tour2Title, body: t.tour2Body },
    { target: 'ahead', title: t.tour3Title, body: t.tour3Body },
    { target: 'tools', title: t.tour4Title, body: t.tour4Body },
    { target: 'hide', title: t.tour5Title, body: t.tour5Body },
    { target: 'voice-fab', title: t.tour6Title, body: t.tour6Body },
  ]
}

export function pageSteps(t: Strings, route: Route): TourStep[] {
  switch (route) {
    case 'visits':
      return [{ target: 'page', title: t.guideVisitsTitle, body: t.guideVisitsBody }]
    case 'reminders':
      return [{ target: 'page', title: t.guideRemindersTitle, body: t.guideRemindersBody }]
    case 'cycle':
      return [
        { target: 'page', title: t.guideCycleTitle, body: t.guideCycleBody },
        { target: 'cycle-tabs', title: t.guideCycleTabsTitle, body: t.guideCycleTabsBody },
        { target: 'cycle-calendar', title: t.guideCycleCalendarTitle, body: t.guideCycleCalendarBody },
        { target: 'cycle-log-button', title: t.guideCycleLogTitle, body: t.guideCycleLogBody },
      ]
    case 'care':
      return [{ target: 'page', title: t.guideCareTitle, body: t.guideCareBody }]
    case 'clinics':
      return [{ target: 'page', title: t.guideClinicsTitle, body: t.guideClinicsBody }]
    case 'profile':
      return [{ target: 'settings', title: t.guideProfileTitle, body: t.guideProfileBody }]
    default:
      return []
  }
}

const PAGES: Route[] = ['visits', 'reminders', 'cycle', 'care', 'clinics', 'profile']
const key = (route: Route) => route === 'cycle' ? 'cr.guide.cycle.v2' : `cr.guide.${route}`

export const guides = {
  seen: (route: Route) => !PAGES.includes(route) || read(key(route), false),
  done: (route: Route) => write(key(route), true),
  reset: () => PAGES.forEach((route) => write(key(route), false)),
}
