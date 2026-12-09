import { api } from './api'
import { confirmationText, markConfirmation, pendingConfirmation } from './clinicConfirmation'
import type { Home, Reminder } from './types'

export interface ReminderLabels {
  taken: string
  later: string
}

let listening = false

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

export async function syncReminders(reminders: Reminder[], discreet: boolean, labels: ReminderLabels): Promise<void> {
  if (!native()) return
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  const current = await LocalNotifications.checkPermissions()
  const permission = current.display === 'prompt' && reminders.length ? await LocalNotifications.requestPermissions() : current
  if (permission.display !== 'granted') return
  await LocalNotifications.registerActionTypes({
    types: [
      {
        id: 'reminder',
        actions: [
          { id: 'taken', title: labels.taken },
          { id: 'later', title: labels.later },
        ],
      },
    ],
  }).catch(() => undefined)
  if (!listening) {
    listening = true
    await LocalNotifications.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
      if (notification.extra?.clinicConfirmation) {
        window.dispatchEvent(new Event('sakhi-open-visits'))
        return
      }
      const reminderId = (notification.extra as { reminderId?: string } | undefined)?.reminderId
      if (actionId === 'taken' && reminderId) void api.reminderTaken(reminderId).catch(() => undefined)
      if (actionId === 'later')
        void LocalNotifications.schedule({
          notifications: [
            {
              ...notification,
              id: (notification.id + 7) % 2_000_000_000,
              schedule: { at: new Date(Date.now() + 30 * 60 * 1000), allowWhileIdle: true },
            },
          ],
        }).catch(() => undefined)
    })
  }
  const pending = await LocalNotifications.getPending()
  const remindersToReplace = pending.notifications.filter(notification => !notification.extra?.clinicConfirmation)
  if (remindersToReplace.length) await LocalNotifications.cancel({ notifications: remindersToReplace })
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
          body: discreet ? 'Open the app to see it' : 'Tap to open Sakhi',
          schedule: at ? { at, allowWhileIdle: true } : { on: { hour, minute }, allowWhileIdle: true },
          actionTypeId: reminder.kind === 'appointment' ? undefined : 'reminder',
          extra: { reminderId: reminder.id },
        },
      ]
    }),
  )
  if (notifications.length) await LocalNotifications.schedule({ notifications })
}

export function isNative(): boolean {
  return native()
}

export async function notifyClinicConfirmation(home: Home, title: string, template: string): Promise<void> {
  if (!native()) return
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return
  const item = pendingConfirmation(home, 'device')
  if (!item) return
  const body = home.profile.discreet ? title : confirmationText(item.detail, home.profile.language ?? 'en-IN', template)
  let id = 0
  for (const char of item.id) id = (id * 31 + char.charCodeAt(0)) | 0
  markConfirmation('device', item.id)
  try {
    await LocalNotifications.schedule({ notifications: [{
      id: Math.abs(id) % 2_000_000_000, title, body, extra: { clinicConfirmation: true },
    }] })
  } catch (error) {
    markConfirmation('device', item.id, false)
    throw error
  }
}
