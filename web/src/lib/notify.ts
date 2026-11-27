import type { Reminder } from './types'

type Capacitor = { isNativePlatform: () => boolean }

const native = () => Boolean((window as unknown as { Capacitor?: Capacitor }).Capacitor?.isNativePlatform())

function reminderTitle(reminder: Reminder, discreet: boolean): string {
  return discreet ? 'You have a reminder' : reminder.title
}

function idFor(reminder: Reminder, index: number): number {
  let hash = index
  for (const char of reminder.id) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return Math.abs(hash) % 2_000_000_000
}

export async function syncReminders(reminders: Reminder[], discreet: boolean): Promise<void> {
  if (!native()) return
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  const permission = await LocalNotifications.requestPermissions()
  if (permission.display !== 'granted') return
  const pending = await LocalNotifications.getPending()
  if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications })
  const now = Date.now()
  const notifications = reminders.flatMap((reminder) =>
    reminder.times.flatMap((time, index) => {
      const [hour, minute] = time.split(':').map(Number)
      const at = reminder.on ? new Date(`${reminder.on}T${time}:00`) : null
      if (at && at.getTime() <= now) return []
      return [
        {
          id: idFor(reminder, index),
          title: reminderTitle(reminder, discreet),
          body: discreet ? 'Open the app to see it' : 'Tap to open CARE RELAY',
          schedule: at ? { at, allowWhileIdle: true } : { on: { hour, minute }, allowWhileIdle: true },
        },
      ]
    }),
  )
  if (notifications.length) await LocalNotifications.schedule({ notifications })
}

export function isNative(): boolean {
  return native()
}
