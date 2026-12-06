import { Capacitor, registerPlugin } from '@capacitor/core'

export type WatchReading = {
  available: boolean
  stepsAllowed: boolean
  sleepAllowed: boolean
  heartAllowed: boolean
  stepsToday?: number
  stepsWeek?: number
  sleepMinutes?: number
  sleepEndedAt?: string
  heartWeekAverage?: number
  stepsTodayError?: boolean
  stepsWeekError?: boolean
  sleepError?: boolean
  heartWeekAverageError?: boolean
}

const bridge = registerPlugin<{
  status(): Promise<WatchReading>
  connect(): Promise<WatchReading>
  read(): Promise<WatchReading>
  openSettings(): Promise<void>
}>('CorosHealth')

export const healthBridge = Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('CorosHealth') ? bridge : null

export function watchState(reading: WatchReading, optedIn: boolean) {
  if (!reading.available) return 'unavailable'
  if (!optedIn || !(reading.stepsAllowed || reading.sleepAllowed || reading.heartAllowed)) return 'needsPermission'
  if ([reading.stepsToday, reading.stepsWeek, reading.sleepMinutes, reading.heartWeekAverage].some(value => value != null)) return 'receiving'
  if (reading.stepsTodayError || reading.stepsWeekError || reading.sleepError || reading.heartWeekAverageError) return 'error'
  return 'waitingForCoros'
}
