import { beforeEach, describe, expect, it, vi } from 'vitest'
import { confirmationText, markConfirmation, pendingConfirmation } from '../clinicConfirmation'
import { notifyClinicConfirmation } from '../notify'
import type { Home } from '../types'

const plugin = vi.hoisted(() => ({ checkPermissions: vi.fn(), schedule: vi.fn() }))
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: plugin }))

const slot = '2035-12-12T11:00+05:30'
const home = {
  profile: { language: 'en-IN' },
  appointments: [
    { id: 'confirmed-visit', status: 'confirmed', slot },
    { id: 'cancelled-visit', status: 'cancelled', slot },
  ],
  timeline: [
    { id: 'cancelled-update', visit_id: 'cancelled-visit', kind: 'clinic_confirmed', detail: slot },
    { id: 'confirmed-update', visit_id: 'confirmed-visit', kind: 'clinic_confirmed', detail: slot },
  ],
} as unknown as Home

describe('clinic confirmations', () => {
  beforeEach(() => {
    const values = new Map<string, string>()
    vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => true } })
    plugin.checkPermissions.mockReset().mockResolvedValue({ display: 'granted' })
    plugin.schedule.mockReset().mockResolvedValue(undefined)
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    })
  })

  it('only announces confirmed visits and tracks each delivery channel separately', () => {
    expect(pendingConfirmation(home, 'voice')?.id).toBe('confirmed-update')
    markConfirmation('voice', 'confirmed-update')
    expect(pendingConfirmation(home, 'voice')).toBeUndefined()
    expect(pendingConfirmation(home, 'device')?.id).toBe('confirmed-update')
  })

  it('uses the clinic’s India time even when the slot contains a different offset', () => {
    const template = 'I booked your visit for {time}, India time.'
    const result = confirmationText('2035-12-12T05:30Z', 'en-IN', template)
    expect(result).toMatch(/11:00/)
    expect(result).not.toContain('{time}')
  })

  it('sends the confirmed time only once and keeps discreet notifications generic', async () => {
    const title = 'You have a visit update'
    const template = 'I booked your clinic visit for {time}, India time.'
    await notifyClinicConfirmation(home, title, template)
    await notifyClinicConfirmation(home, title, template)
    expect(plugin.schedule).toHaveBeenCalledTimes(1)
    expect(plugin.schedule.mock.calls[0][0].notifications[0].body).toContain('11:00')
    markConfirmation('device', 'confirmed-update', false)
    await notifyClinicConfirmation({ ...home, profile: { ...home.profile, discreet: true } }, title, template)
    expect(plugin.schedule.mock.calls[1][0].notifications[0].body).toBe(title)
  })
})
