import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { CycleDay, CycleDayDraft, Home, Period, Reminder } from './types'

export type PeriodEdit = Omit<Period, 'id'>

type Edit =
  | { kind: 'cycle'; day: string; before: CycleDayDraft | null; after: CycleDayDraft }
  | { kind: 'rename'; id: string; before: string; title: string }
  | { kind: 'newReminder'; reminder: Reminder }
  | { kind: 'period'; day: string; before: PeriodEdit | null; after: PeriodEdit; id: string }

type PendingEdit = Edit & { operation: string; needsReview?: boolean }

interface VaultData {
  owner: string
  home?: Home
  cycle?: CycleDay[]
  history?: { id: string; role: 'user' | 'assistant'; text: string }[]
  outbox: PendingEdit[]
}

export const vault = registerPlugin<{
  read(): Promise<{ value?: string }>
  write(options: { value: string; expected?: string }): Promise<{ saved: boolean }>
  draft(options: { id: string; request: string; language: string }): Promise<{ text?: string }>
  addListener(event: 'draftProgress', listener: (update: { id: string; text: string }) => void): Promise<PluginListenerHandle>
  cancelDraft(options: { id: string }): Promise<void>
  sync(options: { owner?: string; token?: string; origin?: string }): Promise<void>
  clear(): Promise<void>
  connected(): Promise<{ online: boolean }>
  prepareModel(options: { pack: string; names: string[]; urls: string[] }): Promise<{ ready: boolean; path?: string }>
}>('OfflineVault')

export const offlineEnabled = Capacitor.getPlatform() === 'android' && globalThis.location?.origin === 'https://localhost'
export async function isOfflineConnection(): Promise<boolean> {
  if (!offlineEnabled) return false
  if (!navigator.onLine) return true
  const status = await vault.connected().catch(() => null)
  return status?.online === false
}

let tail: Promise<unknown> = Promise.resolve()

function serialize<T>(action: () => Promise<T>): Promise<T> {
  const work = tail.then(action)
  tail = work.catch(() => undefined)
  return work
}

function readData(owner: string, value?: string): VaultData {
  if (value) {
    const data = JSON.parse(value) as VaultData
    if (data.owner === owner) return data
  }
  return { owner, outbox: [] }
}

export const offlineRead = (owner: string) => serialize(async () => readData(owner, (await vault.read()).value))
export const offlineClear = () => serialize(() => vault.clear())

export function offlineWrite<T>(owner: string, update: (data: VaultData) => T): Promise<T> {
  return serialize(async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const { value } = await vault.read()
      const data = readData(owner, value)
      const result = update(data)
      const { saved } = await vault.write({ value: JSON.stringify(data), expected: value })
      if (saved) return result
    }
    throw new Error('Offline records changed. Please try again.')
  })
}

export function projectCycle(days: CycleDay[], edits: PendingEdit[]): CycleDay[] {
  const byDate = new Map(days.map(day => [day.day, day]))
  for (const edit of edits) {
    if (edit.kind === 'cycle' && !edit.needsReview) byDate.set(edit.day, { ...edit.after, day: edit.day })
  }
  return [...byDate.values()].sort((a, b) => b.day.localeCompare(a.day))
}

export function projectReminders(reminders: Reminder[], edits: PendingEdit[]): Reminder[] {
  const byId = new Map(reminders.map(reminder => [reminder.id, reminder]))
  for (const edit of edits) {
    if (edit.needsReview) continue
    if (edit.kind === 'newReminder') byId.set(edit.reminder.id, edit.reminder)
    if (edit.kind === 'rename') {
      const reminder = byId.get(edit.id)
      if (reminder) byId.set(edit.id, { ...reminder, title: edit.title })
    }
  }
  return [...byId.values()]
}

export function projectPeriods(periods: Period[], edits: PendingEdit[]): Period[] {
  const byDay = new Map(periods.map(period => [period.start_date, period]))
  for (const edit of edits) {
    if (edit.kind === 'period' && !edit.needsReview) byDay.set(edit.day, { ...edit.after, id: edit.id })
  }
  return [...byDay.values()].sort((a, b) => b.start_date.localeCompare(a.start_date))
}

export function editTarget(edit: Edit): string {
  if (edit.kind === 'newReminder') return `reminder:${edit.reminder.id}`
  if (edit.kind === 'rename') return `reminder:${edit.id}`
  return `${edit.kind}:${edit.day}`
}

export function enqueue(data: VaultData, edit: Edit, operation = crypto.randomUUID()): void {
  if (data.outbox.some(previous => previous.needsReview && editTarget(previous) === editTarget(edit))) {
    throw new Error('An earlier change to this entry needs review')
  }
  data.outbox.push({ ...edit, operation })
}
