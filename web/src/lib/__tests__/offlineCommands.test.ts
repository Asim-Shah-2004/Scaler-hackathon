import { describe, expect, it, vi } from 'vitest'
import { strings } from '../i18n'
import { dateTarget, offlineCommand } from '../offlineCommands'

vi.mock('../api', () => ({ api: {} }))
vi.mock('../offlineLaya', () => ({ layaNavigation: () => Promise.resolve(undefined) }))

describe('offline command routing', () => {
  const t = strings('en-IN')

  it('opens the body canvas directly', async () => {
    expect((await offlineCommand('Show me the 3D body model', undefined, null, t)).action).toEqual({ type: 'show_body_map' })
  })

  it('accepts a common Swanada transcription of calendar', async () => {
    expect((await offlineCommand('open my kalender.', undefined, null, t)).action).toEqual({ type: 'open_cycle_view', panel: 'calendar' })
  })

  it.each(['bn-IN', 'gu-IN', 'hi-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'od-IN', 'pa-IN', 'ta-IN', 'te-IN'])(
    'routes the translated reminders label in %s',
    async language => {
      const local = strings(language)
      expect((await offlineCommand(local.remindersTitle, undefined, null, local)).action)
        .toEqual({ type: 'navigate', screen: 'reminders' })
    },
  )

  it('opens the period form on an explicit day for review', async () => {
    expect((await offlineCommand('Log my period for 2026-01-01', undefined, null, t)).action).toEqual({ type: 'open_period_log', day: '2026-01-01' })
  })

  it('rejects dates that JavaScript would otherwise roll into the next month', () => {
    expect(dateTarget('2026-02-30')).toBeUndefined()
  })
})
