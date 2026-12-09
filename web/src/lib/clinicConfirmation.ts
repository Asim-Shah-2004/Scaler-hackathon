import { locale } from './format'
import { fmt } from './i18n'
import { read, write } from './storage'
import type { Home } from './types'

type Channel = 'notice' | 'voice' | 'device'

export function confirmationText(slot: string, language: string, template: string): string {
  const date = new Date(slot)
  const time = Number.isNaN(date.getTime()) ? slot : new Intl.DateTimeFormat(locale(language), {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(date)
  return fmt(template, { time })
}

export function pendingConfirmation(home: Home, channel: Channel) {
  const now = Date.now()
  for (const event of home.timeline ?? []) {
    if (event.kind !== 'clinic_confirmed' || read(`cr.clinic.${channel}.${event.id}`, false)) continue
    if (channel === 'device' && read(`cr.clinic-notified.${event.id}`, false)) continue
    const visit = home.appointments.find(appointment => appointment.status === 'confirmed' &&
      (!event.visit_id || appointment.id === event.visit_id) && appointment.slot === event.detail)
    if (visit && Date.parse(visit.slot) >= now) return event
  }
}

export function markConfirmation(channel: Channel, id: string, seen = true) {
  write(`cr.clinic.${channel}.${id}`, seen ? true : null)
}
