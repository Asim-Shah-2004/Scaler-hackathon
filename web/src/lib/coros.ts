import { Capacitor, registerPlugin } from '@capacitor/core'

export type WatchReading = {
  available: boolean
  extendedAllowed?: boolean
  stepsAllowed: boolean
  sleepAllowed: boolean
  heartAllowed: boolean
  extendedAvailable?: boolean
  activityAllowed?: boolean
  vitalsAllowed?: boolean
  activeCalories?: number
  exerciseMinutes?: number
  restingHeart?: number
  hrv?: number
  weight?: number
  stepsToday?: number
  stepsWeek?: number
  sleepMinutes?: number
  sleepEndedAt?: string
  heartWeekAverage?: number
  stepsError?: boolean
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
  if (!optedIn || !(reading.stepsAllowed || reading.sleepAllowed || reading.heartAllowed || reading.extendedAllowed)) return 'needsPermission'
  if ([reading.stepsToday, reading.stepsWeek, reading.sleepMinutes, reading.heartWeekAverage, reading.activeCalories, reading.exerciseMinutes, reading.restingHeart, reading.hrv, reading.weight].some(value => value != null)) return 'receiving'
  if (reading.stepsError || reading.sleepError || reading.heartWeekAverageError) return 'error'
  return 'waitingForCoros'
}
