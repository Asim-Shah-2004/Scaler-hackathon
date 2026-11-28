import type { StringKey, Strings } from './i18n'
import { fmt } from './i18n'
import type { CardType } from './types'

const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)

export function cardLabel(t: Strings, type: CardType): string {
  return t[`card${cap(type)}` as StringKey] ?? type
}

export function cardTitle(t: Strings, type: CardType, fallback: string): string {
  if (type === 'info') return fallback
  return t[`title${cap(type)}` as StringKey] ?? fallback
}

const LINE_KEYS: Record<string, StringKey> = {
  concern: 'lineConcern',
  symptoms: 'lineSymptoms',
  duration: 'lineDuration',
  specialist: 'lineSpecialist',
  facility: 'lineFacility',
  distance: 'lineDistance',
  when: 'lineWhen',
  mode: 'lineMode',
  reminder: 'lineReminder',
  times: 'lineTimes',
  for: 'lineFor',
  notes: 'lineNotes',
  started: 'lineStarted',
  flow: 'lineFlow',
  pain: 'linePain',
  barrier: 'lineBarrier',
  note: 'lineNote',
  reason: 'lineReason',
  name: 'lineName',
  age: 'lineAge',
  city: 'lineCity',
  pregnant: 'linePregnant',
  due_date: 'lineDueDate',
}

export function lineLabel(t: Strings, key: string): string {
  return LINE_KEYS[key] ? t[LINE_KEYS[key]] : key
}

const SPECIALIST_NAMES: Record<string, string> = {
  Gynaecologist: 'gynaecology',
  'Pregnancy care (Obstetrician)': 'obstetrics',
  'Hormone specialist (Endocrinologist)': 'endocrinology',
  'Fertility specialist': 'fertility',
  Counsellor: 'mental_health',
  Dietitian: 'nutrition',
  'General physician': 'general',
}

export function specialty(t: Strings, key: string): string {
  return t[`spec${cap(key)}` as StringKey] ?? key
}

const VALUE_KEYS: Record<string, StringKey> = {
  'Video consult': 'videoConsult',
  Visit: 'inPerson',
  'Until you stop it': 'untilStopped',
  'Any time today': 'anyTimeToday',
  light: 'flowLight',
  medium: 'flowMedium',
  heavy: 'flowHeavy',
  transport: 'barrierTransport',
  distance: 'barrierDistance',
  childcare: 'barrierChildcare',
  cost: 'barrierCost',
  family: 'barrierFamily',
  work: 'barrierWork',
  language: 'barrierLanguage',
  stigma: 'barrierStigma',
  other: 'barrierOther',
}

export function lineValue(t: Strings, key: string, value: string | number | boolean, date: (iso: string) => string): string {
  if (typeof value === 'boolean') return value ? t.yes : t.no
  const text = String(value)
  if ((key === 'when' || key === 'started' || key === 'due_date') && /^\d{4}-\d{2}-\d{2}/.test(text)) return date(text)
  if (key === 'specialist' && SPECIALIST_NAMES[text]) return specialty(t, SPECIALIST_NAMES[text])
  if (key === 'for') {
    const days = text.match(/^(\d+) days$/)
    if (days) return fmt(t.lineDays, { n: days[1] })
  }
  return VALUE_KEYS[text] ? t[VALUE_KEYS[text]] : text
}

const OPTION_KEYS: Record<string, StringKey> = {
  'Video consult from home': 'optVideoHome',
  'Nearer partner facility': 'optNearerFacility',
  'Free 102 transport in pregnancy (JSSK)': 'optTransport',
  'Referral to a facility near you': 'optReferral',
  'Short slot near your home': 'optShortSlot',
  'Coordinator call at a time you choose': 'optChosenTime',
  'Free care at government hospitals': 'optFreeGovt',
  'Ayushman Bharat (PM-JAY) cover': 'optPmjay',
  'JSSK free maternity care': 'optJssk',
  'Discreet mode for shared phones': 'optDiscreet',
  'Coordinator calls only at your chosen time': 'optCallsChosen',
  'Evening or Saturday slot': 'optEvening',
  'Video consult in your break': 'optVideoBreak',
  'Coordinator who speaks your language': 'optSameLanguage',
  'Private conversation with a woman coordinator': 'optWomanCoordinator',
  'A coordinator will call to understand and help': 'optCoordinatorCall',
}

export function option(t: Strings, text: string): string {
  return OPTION_KEYS[text] ? t[OPTION_KEYS[text]] : text
}

const EVENT_KEYS: Record<string, StringKey> = {
  'Concern shared with your care team': 'evConcern',
  'Appointment booked': 'evAppointment',
  'Appointment cancelled': 'evAppointmentCancelled',
  'Reminder set': 'evReminder',
  'Period logged': 'evPeriod',
  'Your coordinator will help with this': 'evBarrier',
  'Callback requested': 'evCallback',
  'Referral sent with your consent': 'evReferral',
  'Emergency help shown': 'evEmergency',
  'Your care coordinator is working on this': 'evWorking',
  'Your care coordinator closed this request': 'evClosed',
  'Message from your care coordinator': 'evNote',
}

export function eventTitle(t: Strings, title: string): string {
  return EVENT_KEYS[title] ? t[EVENT_KEYS[title]] : title
}

const ERROR_KEYS: Record<string, StringKey> = {
  stt_failed: 'errStt',
  empty: 'errEmpty',
  llm_unavailable: 'errLlm',
  key_not_set: 'errKey',
}

export function errorText(t: Strings, code: string, fallback: string): string {
  return ERROR_KEYS[code] ? t[ERROR_KEYS[code]] : fallback
}

export function reminderTitle(t: Strings, reminder: { kind: string; title: string; specialty?: string; facility?: string }): string {
  if (reminder.kind === 'appointment' && reminder.specialty)
    return fmt(t.visitAt, { specialty: specialty(t, reminder.specialty), clinic: reminder.facility ?? '' })
  if (reminder.kind === 'appointment') return t.visitReminder
  return reminder.title
}

const TASK_TITLES: Record<string, StringKey> = {
  'Confirm booked appointment with facility': 'taskConfirmVisit',
  'Callback requested': 'taskCallback',
  'Emergency red flag': 'taskEmergency',
  'Severe period pain or heavy flow logged': 'taskHeavyPeriod',
}

export function taskTitle(t: Strings, title: string): string {
  if (TASK_TITLES[title]) return t[TASK_TITLES[title]]
  const barrier = title.match(/^Barrier: (\w+)$/)
  if (barrier) return `${t.cardBarrier}: ${VALUE_KEYS[barrier[1]] ? t[VALUE_KEYS[barrier[1]]] : barrier[1]}`
  const referral = title.match(/^Referral to (.+)$/)
  if (referral) return `${t.cardReferral}: ${referral[1]}`
  return title
}

const TASK_KINDS: Record<string, CardType> = {
  concern: 'concern',
  appointment: 'appointment',
  barrier: 'barrier',
  callback: 'callback',
  referral: 'referral',
  emergency: 'emergency',
}

export function taskKind(t: Strings, kind: string): string {
  if (kind === 'asha_visit') return t.ashaEyebrow
  return TASK_KINDS[kind] ? cardLabel(t, TASK_KINDS[kind]) : kind
}

export function priority(t: Strings, level: string): string {
  return t[`priority${cap(level)}` as StringKey] ?? level
}

const ISO = /\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2})?)?/g

export function readable(text: string, date: (iso: string) => string): string {
  return text.replace(ISO, (match) => date(match))
}
