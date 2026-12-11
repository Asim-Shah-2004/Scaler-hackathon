import type { Benefits, Pregnancy, DocumentDraft, DoctorNote } from "./types"
import type { ChatTour } from '../state'
import type { CustomRecipe, DayPlan, MealSlot } from './mealPlan'
import { read, write } from './storage'
import { todayIso } from './format'
import { enqueue, offlineClear, offlineEnabled, offlineRead, offlineWrite, projectCycle, projectPeriods, projectReminders, vault } from './offlineStore'
import { RealtimeSpeech } from './realtimeSpeech'
import type { AnatomyModel } from './anatomy'
import type { LessonTopic, AppConfig, AshaVisit, BodyMark, BodyPoint, BodyRegion, Card, CareNote, CycleDay, CycleDayDraft, CyclePanel, CycleSummary, Facility, Home, Measurement, Profile, Reminder, ProviderDetails, ProviderListing, ProviderSearchContext, ProviderSpecialty, Task, TurnEvent, WorkspacePanel } from './types'
import type { CarePlan, ClinicDoctorPreferences, ClinicNoteApproval } from './types'

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || (offlineEnabled ? 'https://carerelay-344920654513.asia-south1.run.app' : '')
export const hostedAppUrl = () => new URL('/app/', BASE || window.location.origin)
const TOKEN_KEY = 'cr.token'

let token: string | null = read<string | null>(TOKEN_KEY, null)
let onUnauthorized: () => void = () => undefined

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export function setSession(value: string | null, preserveOffline = false): void {
  if (offlineEnabled && value === null) void vault.sync({}).catch(() => undefined)
  if (offlineEnabled && !preserveOffline && value !== token) void offlineClear().catch(() => undefined)
  token = value
  write(TOKEN_KEY, value)
}

export function hasSession(): boolean {
  return Boolean(token)
}

export function liveSpeech(language: string, partial: (text: string) => void): RealtimeSpeech | null {
  if (!token || typeof WebSocket === 'undefined') return null
  const endpoint = new URL(`${BASE}/v1/voice/realtime`, window.location.origin)
  endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:'
  return new RealtimeSpeech(new WebSocket(endpoint), JSON.stringify({ token, language }), partial)
}

export function onSessionExpired(handler: () => void): void {
  onUnauthorized = handler
}

function headers(extra?: HeadersInit): HeadersInit {
  return { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (offlineEnabled && !navigator.onLine) throw new TypeError('Offline')
  const response = await fetch(BASE + path, { ...init, signal: init.signal ?? AbortSignal.timeout(12000), headers: headers(init.headers) })
  if (response.status === 401 && token) onUnauthorized()
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new ApiError(response.status, typeof body.detail === 'string' ? body.detail : 'Something went wrong')
  }
  return response.json() as Promise<T>
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
})

type History = { id: string; role: 'user' | 'assistant'; text: string }[]
type Snapshot = { home: Home; cycle: CycleDay[]; history: History }

function owner() {
  const profile = read<Profile | null>('cr.profile', null)
  return offlineEnabled && token && profile?.role === 'patient' ? profile.id : null
}

function cacheStatus(pending: number, needsReview: number) {
  window.dispatchEvent(new CustomEvent('sakhi-sync', { detail: { pending, needsReview } }))
}

function reportQueue(edits: { needsReview?: boolean }[]) {
  const conflicts = edits.filter(edit => edit.needsReview).length
  cacheStatus(edits.length - conflicts, conflicts)
}

export async function offlineConflicts() {
  const user = owner()
  if (!user) return []
  const data = await offlineRead(user)
  return data.outbox.filter(edit => edit.needsReview)
}

async function snapshot<K extends keyof Snapshot>(key: K, path: string): Promise<Snapshot[K]> {
  const session = token
  const user = owner()
  if (!user) return request<Snapshot[K]>(path)
  if (navigator.onLine) {
    try {
      const fresh = await request<Snapshot[K]>(path)
      if (token !== session) throw new Error('Session changed')
      await offlineWrite(user, data => { Object.assign(data, { [key]: fresh }) }).catch(() => undefined)
    } catch (error) {
      if (!isUnreachable(error)) throw error
    }
  }
  if (token !== session) throw new Error('Session changed')
  const data = await offlineRead(user)
  reportQueue(data.outbox)
  if (key === 'home' && data.home) {
    const periods = projectPeriods(data.home.periods, data.outbox)
    const changing = data.outbox.some(edit => edit.kind === 'period' && !edit.needsReview)
    const cycle = changing ? { logged: periods.length, status: data.home.cycle.status, last_start: periods[0]?.start_date } : data.home.cycle
    return { ...data.home, periods, cycle, reminders: projectReminders(data.home.reminders, data.outbox) } as Snapshot[K]
  }
  if (key === 'cycle' && data.cycle) return projectCycle(data.cycle, data.outbox) as Snapshot[K]
  if (key === 'history' && data.history) return data.history as Snapshot[K]
  throw new Error('Connect once to download your records')
}

function isUnreachable(error: unknown) {
  return error instanceof TypeError || (error instanceof DOMException && error.name === 'TimeoutError')
}

export async function syncOffline(): Promise<void> {
  const user = owner()
  const session = token
  if (!user || !session) return
  const { outbox } = await offlineRead(user)
  if (token !== session) return
  reportQueue(outbox)
  if (outbox.some(item => !item.needsReview)) await vault.sync({ owner: user, token: session, origin: BASE })
}

async function renameReminder(id: string, title: string): Promise<Reminder> {
  const user = owner()
  if (!user) return request('/v1/reminders/' + encodeURIComponent(id), json('PATCH', { title }))
  if (!title.trim() || title.trim().length > 120) throw new Error('Enter a reminder title')
  if (!(await offlineRead(user)).home) await snapshot('home', '/v1/home')
  const previous = await offlineWrite(user, data => {
    const current = projectReminders(data.home?.reminders ?? [], data.outbox).find(reminder => reminder.id === id)
    if (!current) throw new Error('Reminder is unavailable')
    enqueue(data, { kind: 'rename', id, before: current.title, title: title.trim() })
    return current
  })
  reportQueue((await offlineRead(user)).outbox)
  void syncOffline().catch(() => undefined)
  return { ...previous, title: title.trim() }
}

async function saveCycleDay(day: string, body: CycleDayDraft): Promise<CycleDay> {
  const user = owner()
  if (!user) return request<CycleDay>('/v1/cycle/days/' + day, json('PUT', body))
  if (!(await offlineRead(user)).cycle) await snapshot('cycle', '/v1/cycle/days')
  await offlineWrite(user, data => {
    const before = projectCycle(data.cycle ?? [], data.outbox).find(entry => entry.day === day) ?? null
    enqueue(data, { kind: 'cycle', day, before, after: { ...body, symptoms: [...new Set(body.symptoms.map(symptom => symptom.trim()).filter(Boolean))] } })
  })
  reportQueue((await offlineRead(user)).outbox)
  void syncOffline().catch(() => undefined)
  return { ...body, day }
}

async function addReminder(body: { title: string; day: string; time: string }): Promise<Reminder> {
  const user = owner()
  if (!user) return request('/v1/reminders', json('POST', body))
  const title = body.title.trim()
  const when = Date.parse(`${body.day}T${body.time}:00+05:30`)
  if (!title || title.length > 120 || !Number.isFinite(when) || when <= Date.now()) throw new Error('Pick a future date and time')
  if (!(await offlineRead(user)).home) await snapshot('home', '/v1/home')
  const operation = crypto.randomUUID()
  const reminder = { id: `rem_offline_${user}_${operation}`, title, kind: 'other', on: body.day, times: [body.time], created_at: new Date().toISOString() }
  const outbox = await offlineWrite(user, data => {
    enqueue(data, { kind: 'newReminder', reminder }, operation)
    return data.outbox
  })
  reportQueue(outbox)
  void syncOffline().catch(() => undefined)
  return reminder
}

async function logPeriod(body: { start_date?: string; end_date?: string | null; flow?: string | null; pain?: number | null }): Promise<CycleSummary> {
  const user = owner()
  if (!user) return request('/v1/periods', json('POST', body))
  const day = body.start_date ?? todayIso()
  if (day > todayIso() || (body.end_date && (body.end_date < day || body.end_date > todayIso()))) throw new Error('Check the period dates')
  if (!(await offlineRead(user)).home) await snapshot('home', '/v1/home')
  const result = await offlineWrite(user, data => {
    if (!data.home) throw new Error('Connect once to download your records')
    const periods = projectPeriods(data.home.periods, data.outbox)
    const before = periods.find(period => period.start_date === day) ?? null
    enqueue(data, { kind: 'period', day, id: `per_${user}_${day}`, before, after: { ...before, ...body, start_date: day } })
    return { cycle: data.home.cycle, outbox: data.outbox }
  })
  reportQueue(result.outbox)
  void syncOffline().catch(() => undefined)
  return result.cycle
}

export const api = {
  vapiGrant: () => request<{ grant: string; language: string; vapi_token?: string }>('/v1/vapi/grant', json('POST')),
  config: () => request<AppConfig>('/v1/config'),
  appVersion: () => request<{ build: string; apk: Record<string, unknown> }>('/v1/app/version'),
  demoLogin: (phone: string, code: string) =>
    request<{ token: string; user: Profile }>('/v1/auth/demo', json('POST', { phone, code })),
  firebaseLogin: (idToken: string) =>
    request<{ token: string; user: Profile }>('/v1/auth/firebase', json('POST', { id_token: idToken })),
  authorizeAndroidLogin: (idToken: string, challenge: string) =>
    request<{ code: string }>('/v1/auth/android/authorize', json('POST', { id_token: idToken, challenge })),
  authorizeAndroidSession: (challenge: string) =>
    request<{ code: string }>('/v1/auth/android/authorize-session', json('POST', { challenge })),
  redeemAndroidLogin: (code: string, verifier: string) =>
    request<{ token: string; user: Profile }>('/v1/auth/android/redeem', json('POST', { code, verifier })),
  preferenceDraft: (answers?: string[]) => request<{ preferences: string[]; generated: boolean }>('/v1/me/preference-draft', json('POST', answers ? { answers, include_recent: false } : undefined)),
  me: () => request<Profile>('/v1/me'),
  updateMe: (patch: Partial<Profile>) => request<Profile>('/v1/me', json('PATCH', patch)),
  clinicDoctors: () => request<ClinicDoctorPreferences>('/v1/me/clinic-doctors'),
  setClinicDoctor: (doctor_id: string) => request<ClinicDoctorPreferences>('/v1/me/clinic-doctors', json('PUT', { doctor_id })),
  forget: async () => {
    if (offlineEnabled) await vault.sync({})
    const result = await request<{ removed: number }>('/v1/me/data', json('DELETE'))
    if (offlineEnabled) await offlineClear()
    return result
  },
  home: () => snapshot('home', '/v1/home'),
  history: () => snapshot('history', '/v1/history'),
  draftMealPlan: (body: { brief: string; diet: DayPlan['diet']; focus: DayPlan['goal']; current: Partial<Record<MealSlot, CustomRecipe['ingredients']>>; language: string; slot?: MealSlot }, signal: AbortSignal) =>
    request<{ meals: Partial<Record<MealSlot, CustomRecipe>> }>('/v1/nutrition/plan', { ...json('POST', body), signal }),
  bodyMarks: () => request<BodyMark[]>('/v1/me/body-marks'),
  providerPhoto: (name: string, signal?: AbortSignal) => request<{ url: string }>('/v1/provider-photo', { ...json('POST', { name }), signal }),
  benefits: () => request<Benefits>('/v1/me/benefits'),
  pregnancy: () => request<Pregnancy>('/v1/me/pregnancy'),
  clinicNoteApproval: () => request<{ approval: ClinicNoteApproval | null }>('/v1/me/doctor-note/clinic-approval'),
  approveClinicNote: (doctor_id: string, note_created_at: string, mode: ClinicNoteApproval['mode']) =>
    request<{ approval: ClinicNoteApproval }>('/v1/me/doctor-note/clinic-approval', json('PUT', { doctor_id, note_created_at, mode })),
  revokeClinicNote: () => request<{ approval: null }>('/v1/me/doctor-note/clinic-approval', json('DELETE')),
  saveDoctorNotePdf: (note_created_at: string, pdf: Blob, signal?: AbortSignal) => {
    const form = new FormData()
    form.append('note_created_at', note_created_at)
    form.append('layout', 'clinical-summary-v1')
    form.append('pdf', pdf, 'sakhi-doctor-note.pdf')
    return request<{ ready: boolean }>('/v1/me/doctor-note/pdf', { method: 'PUT', body: form, signal })
  },
  savePlanPdf: (id: string, pdf: Blob) => {
    const form = new FormData()
    form.append('pdf', pdf, 'sakhi-care-plan.pdf')
    return request<{ plan: CarePlan }>(`/v1/me/plans/${encodeURIComponent(id)}/pdf`, { method: 'PUT', body: form })
  },
  doctorNotePdf: async () => {
    const result = await fetch(BASE + '/v1/me/doctor-note/pdf', { headers: headers(), signal: AbortSignal.timeout(12000) })
    if (result.status === 401 && token) onUnauthorized()
    if (!result.ok) throw new ApiError(result.status, 'Could not load doctor note PDF')
    return result.blob()
  },
  doctorNote: () => request<{ note: DoctorNote | null }>('/v1/me/doctor-note'),
  writeDoctorNote: () => request<{ note: DoctorNote }>('/v1/me/doctor-note', { ...json('POST'), signal: AbortSignal.timeout(45000) }),
  sendToWhatsapp: (what: 'doctor_note' | 'benefits', signal?: AbortSignal) =>
    request<{ sent: number }>('/v1/me/whatsapp/send', { ...json('POST', { what }), signal }),
  whatsappStatus: () => request<{ configured: boolean; connected: boolean; pending?: boolean }>('/v1/whatsapp'),
  linkWhatsapp: () => request<{ url: string }>('/v1/whatsapp/link', json('POST')),
  unlinkWhatsapp: () => request<{ connected: boolean }>('/v1/whatsapp/link', json('DELETE')),
  saveBodyMark: (body: BodyPoint & { id: string }) => request<BodyMark>('/v1/me/body-marks', json('POST', body)),
  prepareVisit: (provider_id: string, provider_name: string) => request<{ questions: string[] }>('/v1/me/visit-preparation', json('POST', { provider_id, provider_name })),
  updateCareNote: (note: CareNote, text: string) => {
    const id = encodeURIComponent(note.id.split(':').at(-1) ?? note.id)
    return request<CareNote>(`/v1/me/care-notes/${id}`, json('PATCH', { text, updated_at: note.updated_at }))
  },
  careNotes: () => request<CareNote[]>('/v1/me/care-notes'),
  saveCareNote: (body: Omit<CareNote, 'created_at' | 'has_source'>) => request<CareNote>('/v1/me/care-notes', json('POST', body)),
  attachCareSource: (id: string, image: Blob) => {
    const form = new FormData()
    form.append('image', image, 'report.jpg')
    return request<CareNote>(`/v1/me/care-notes/${encodeURIComponent(id.split(':').at(-1) ?? id)}/source`, { method: 'PUT', body: form })
  },
  careFollowUp: (id: string, when: { title: string; day: string; time: string }) =>
    request<unknown>(`/v1/me/care-notes/${encodeURIComponent(id.split(':').at(-1) ?? id)}/follow-up`, json('POST', when)),
  careSource: async (id: string, signal?: AbortSignal) => {
    const result = await fetch(`${BASE}/v1/me/care-notes/${encodeURIComponent(id.split(':').at(-1) ?? id)}/source`, { headers: headers(), signal })
    if (result.status === 401 && token) onUnauthorized()
    if (!result.ok) throw new ApiError(result.status, 'Could not load original image')
    return result.blob()
  },
  providerDetails: (id: string, signal: AbortSignal) => request<ProviderDetails>('/v1/providers/' + encodeURIComponent(id), { signal }),
  searchProviders: (location: { city: string } | { lat: number; lon: number }, specialty: ProviderSpecialty, signal: AbortSignal, directory: 'doctor' | 'clinic' = 'doctor', limit?: number, remember?: boolean) =>
    request<ProviderListing[]>('/v1/providers/search', { ...json('POST', { ...location, specialty, directory, limit, remember }), signal }),
  decide: (id: string, decision: 'confirm' | 'dismiss' | 'undo') =>
    request<Card>(`/v1/cards/${id}/${decision}`, json('POST')),
  changeSlot: (id: string, slot: string) => request<Card>(`/v1/cards/${id}/slot`, json('POST', { slot })),
  renameReminder,
  stopReminder: (id: string) => request(`/v1/reminders/${id}`, json('DELETE')),
  addReminder,
  cancelAppointment: (id: string) => request(`/v1/appointments/${id}`, json('DELETE')),
  retryClinicCall: (id: string) => request(`/v1/me/visits/${encodeURIComponent(id)}/call-clinic`, json('POST')),
  logPeriod,
  cycleSample: (days?: number) => request<{ entries: Pick<CycleDay, 'day' | 'flow' | 'pain' | 'sleep_hours'>[] }>(days ? '/v1/cycle/sample?days=' + days : '/v1/cycle/sample'),
  saveCycleSample: (days: number) => request<{ entries: Pick<CycleDay, 'day' | 'flow' | 'pain' | 'sleep_hours'>[] }>('/v1/cycle/sample', json('PUT', { days })),
  cycleDays: () => snapshot('cycle', '/v1/cycle/days'),
  saveCycleDay,
  facilities: (specialty?: string) =>
    request<Facility[]>(`/v1/facilities${specialty ? `?specialty=${specialty}` : ''}`),
  tasks: () => request<{ tasks: Task[]; stats: Record<string, number> }>('/v1/coordinator/tasks'),
  updateTask: (id: string, patch: { status?: string; note?: string }) =>
    request<Task>(`/v1/coordinator/tasks/${id}`, json('PATCH', patch)),
  patient: (userId: string) => request<Home & { profile: Profile & { phone_full: string } }>(
    `/v1/coordinator/patients/${userId}`,
  ),
  transcribe: (audio: Blob, language: string) => {
    const form = new FormData()
    form.append('audio', audio, 'note.webm')
    form.append('language', language)
    return request<{ text: string }>('/v1/voice/transcribe', { method: 'POST', body: form })
  },
  greetingUrl: (language: string, first = false) => `${BASE}/v1/voice/greeting?language=${language}&first=${first}`,
  speakUrl: async (text: string, language: string) => {
    if (offlineEnabled && !navigator.onLine) throw new TypeError('Offline')
    const response = await fetch(`${BASE}/v1/voice/speak`, {
      method: 'POST',
      headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ text: text.slice(0, 600), language }),
    })
    if (!response.ok) throw new ApiError(response.status, 'Voice unavailable')
    return URL.createObjectURL(await response.blob())
  },
  reminderTaken: (id: string) => request<{ status: string }>(`/v1/reminders/${id}/taken`, json('POST')),
  ashaVisits: () => request<AshaVisit[]>('/v1/asha/visits'),
  recordVisit: (text: string, language: string) => {
    const form = new FormData()
    form.append('text', text)
    form.append('language', language)
    return request<AshaVisit>('/v1/asha/visits', { method: 'POST', body: form })
  },
  photo: (image: Blob, language: string, preview = false, question?: string) => {
    const form = new FormData()
    form.append('image', image, 'photo.jpg')
    form.append('language', language)
    if (preview) form.append('preview', 'true')
    if (question) form.append('question', question.slice(0, 500))
    return request<{ kind: string; text: string; cards: Card[]; measurements?: Measurement[] }>('/v1/voice/photo', { method: 'POST', body: form })
  },
  opener: (language: string) => request<{ text: string | null }>(`/v1/voice/opener?language=${language}`),
  greetingText: (language: string, first = false) =>
    request<{ text: string }>(`/v1/voice/greeting/text?language=${language}&first=${first}`),
}

export async function* streamTurn(
  input: { audio?: Blob; text?: string; language: string; speak?: boolean; screen?: string; underlyingScreen?: string; bodyRegion?: BodyRegion; workspacePanel?: WorkspacePanel; providerSearch?: ProviderSearchContext; anatomyTopic?: LessonTopic; anatomyModel?: AnatomyModel; cyclePanel?: CyclePanel; cycleDay?: string; cycleEditing?: boolean; chatTour?: ChatTour; voiceSetup?: boolean; documentDraft?: DocumentDraft; visible?: string; glance?: string },
  signal?: AbortSignal,
): AsyncGenerator<TurnEvent> {
  const form = new FormData()
  form.append('language', input.language)
  form.append('speak', String(input.speak ?? true))
  if (input.screen) form.append('screen', input.screen)
  if (input.underlyingScreen && input.underlyingScreen !== input.screen) form.append('underlying_screen', input.underlyingScreen)
  if (input.bodyRegion) form.append('body_region', input.bodyRegion)
  if (input.workspacePanel) form.append('workspace_panel', input.workspacePanel)
  if (input.providerSearch) form.append('provider_search', JSON.stringify(input.providerSearch))
  if (input.anatomyTopic) form.append('anatomy_topic', input.anatomyTopic)
  if (input.anatomyModel) form.append('anatomy_model', input.anatomyModel)
  if (input.cyclePanel) form.append('cycle_panel', input.cyclePanel)
  if (input.cycleDay) form.append('cycle_day', input.cycleDay)
  if (input.chatTour) {
    form.append('touring', 'true')
    form.append('tour_step', String(input.chatTour.step))
    form.append('tour_total', String(input.chatTour.total))
    form.append('tour_feature', input.chatTour.feature)
  }
  if (input.voiceSetup) form.append('voice_setup', 'true')
  if (input.visible) form.append('visible', input.visible.slice(0, 160))
  if (input.glance) form.append('glance', input.glance)
  if (input.documentDraft) form.append('document_draft', JSON.stringify(input.documentDraft))
  if (input.cycleEditing) form.append('cycle_editing', 'true')
  if (input.audio) form.append('audio', input.audio, `speech.${input.audio.type.includes('mp4') ? 'm4a' : 'webm'}`)
  if (input.text) form.append('text', input.text)
  const response = await fetch(`${BASE}/v1/voice/turn`, { method: 'POST', body: form, headers: headers(), signal })
  if (response.status === 401) onUnauthorized()
  if (!response.ok || !response.body) throw new ApiError(response.status, 'Could not reach Sakhi')
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as TurnEvent
  }
  if (buffer.trim()) yield JSON.parse(buffer) as TurnEvent
}
