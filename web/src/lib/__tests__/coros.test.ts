import { describe, expect, it } from 'vitest'
import { watchState, type WatchReading } from '../coros'

const health: WatchReading = { available: true, stepsAllowed: true, sleepAllowed: false, heartAllowed: false }

describe('COROS connection state', () => {
  it('separates app access from watch data arriving', () => {
    expect(watchState(health, false)).toBe('needsPermission')
    expect(watchState(health, true)).toBe('waitingForCoros')
    expect(watchState({ ...health, stepsToday: 0 }, true)).toBe('receiving')
    expect(watchState({ ...health, stepsWeek: 1200 }, true)).toBe('receiving')
  })

  it('shows failure without a reading but preserves partial readings', () => {
    expect(watchState({ ...health, stepsWeekError: true }, true)).toBe('error')
    expect(watchState({ ...health, stepsWeekError: true, stepsToday: 250 }, true)).toBe('receiving')
    expect(watchState({ ...health, available: false }, true)).toBe('unavailable')
  })
})
