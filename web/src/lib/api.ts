import type { CustomRecipe, DayPlan, MealSlot } from './mealPlan'
import { read, write } from './storage'
import { RealtimeSpeech } from './realtimeSpeech'
import type { AnatomyModel } from './anatomy'
import type { LessonTopic, AppConfig, AshaVisit, BodyMark, BodyPoint, BodyRegion, Card, CareNote, CycleDay, CycleDayDraft, CyclePanel, CycleSummary, Facility, Home, Measurement, Profile, ProviderDetails, ProviderListing, ProviderSpecialty, Task, TurnEvent, WorkspacePanel } from './types'

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''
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

export function setSession(value: string | null): void {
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
  const response = await fetch(BASE + path, { ...init, headers: headers(init.headers) })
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

export const api = {
  config: () => request<AppConfig>('/v1/config'),
  appVersion: () => request<{ build: string; apk: Record<string, unknown> }>('/v1/app/version'),
  demoLogin: (phone: string, code: string) =>
    request<{ token: string; user: Profile }>('/v1/auth/demo', json('POST', { phone, code })),
  firebaseLogin: (idToken: string) =>
    request<{ token: string; user: Profile }>('/v1/auth/firebase', json('POST', { id_token: idToken })),
  me: () => request<Profile>('/v1/me'),
  updateMe: (patch: Partial<Profile>) => request<Profile>('/v1/me', json('PATCH', patch)),
  forget: () => request<{ removed: number }>('/v1/me/data', json('DELETE')),
  home: () => request<Home>('/v1/home'),
  history: () => request<{ role: 'user' | 'assistant'; text: string }[]>('/v1/history'),
  draftMealPlan: (body: { brief: string; diet: DayPlan['diet']; focus: DayPlan['goal']; current: Partial<Record<MealSlot, CustomRecipe['ingredients']>>; language: string; slot?: MealSlot }, signal: AbortSignal) =>
    request<{ meals: Partial<Record<MealSlot, CustomRecipe>> }>('/v1/nutrition/plan', { ...json('POST', body), signal }),
  bodyMarks: () => request<BodyMark[]>('/v1/me/body-marks'),
  providerPhoto: (name: string, signal?: AbortSignal) => request<{ url: string }>('/v1/provider-photo', { ...json('POST', { name }), signal }),
  whatsappStatus: () => request<{ configured: boolean; connected: boolean; pending?: boolean }>('/v1/whatsapp'),
  linkWhatsapp: () => request<{ url: string }>('/v1/whatsapp/link', json('POST')),
  unlinkWhatsapp: () => request<{ connected: boolean }>('/v1/whatsapp/link', json('DELETE')),
  saveBodyMark: (body: BodyPoint & { id: string }) => request<BodyMark>('/v1/me/body-marks', json('POST', body)),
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
  searchProviders: (location: { city: string } | { lat: number; lon: number }, specialty: ProviderSpecialty, signal: AbortSignal, directory: 'doctor' | 'clinic' = 'doctor') =>
    request<ProviderListing[]>('/v1/providers/search', { ...json('POST', { ...location, specialty, directory }), signal }),
  decide: (id: string, decision: 'confirm' | 'dismiss' | 'undo') =>
    request<Card>(`/v1/cards/${id}/${decision}`, json('POST')),
  changeSlot: (id: string, slot: string) => request<Card>(`/v1/cards/${id}/slot`, json('POST', { slot })),
  stopReminder: (id: string) => request(`/v1/reminders/${id}`, json('DELETE')),
  addReminder: (body: { title: string; day: string; time: string }) => request('/v1/reminders', json('POST', body)),
  cancelAppointment: (id: string) => request(`/v1/appointments/${id}`, json('DELETE')),
  logPeriod: (body: { start_date?: string; end_date?: string | null; flow?: string | null; pain?: number | null }) =>
    request<CycleSummary>('/v1/periods', json('POST', body)),
  cycleDays: () => request<CycleDay[]>('/v1/cycle/days'),
  saveCycleDay: (day: string, body: CycleDayDraft) => request<CycleDay>(`/v1/cycle/days/${day}`, json('PUT', body)),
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
  photo: (image: Blob, language: string, preview = false) => {
    const form = new FormData()
    form.append('image', image, 'photo.jpg')
    form.append('language', language)
    if (preview) form.append('preview', 'true')
    return request<{ kind: string; text: string; cards: Card[]; measurements?: Measurement[] }>('/v1/voice/photo', { method: 'POST', body: form })
  },
  opener: (language: string) => request<{ text: string | null }>(`/v1/voice/opener?language=${language}`),
  greetingText: (language: string, first = false) =>
    request<{ text: string }>(`/v1/voice/greeting/text?language=${language}&first=${first}`),
}

export async function* streamTurn(
  input: { audio?: Blob; text?: string; language: string; speak?: boolean; screen?: string; underlyingScreen?: string; bodyRegion?: BodyRegion; workspacePanel?: WorkspacePanel; anatomyTopic?: LessonTopic; anatomyModel?: AnatomyModel; cyclePanel?: CyclePanel; cycleDay?: string; cycleEditing?: boolean; touring?: boolean },
  signal?: AbortSignal,
): AsyncGenerator<TurnEvent> {
  const form = new FormData()
  form.append('language', input.language)
  form.append('speak', String(input.speak ?? true))
  if (input.screen) form.append('screen', input.screen)
  if (input.underlyingScreen && input.underlyingScreen !== input.screen) form.append('underlying_screen', input.underlyingScreen)
  if (input.bodyRegion) form.append('body_region', input.bodyRegion)
  if (input.workspacePanel) form.append('workspace_panel', input.workspacePanel)
  if (input.anatomyTopic) form.append('anatomy_topic', input.anatomyTopic)
  if (input.anatomyModel) form.append('anatomy_model', input.anatomyModel)
  if (input.cyclePanel) form.append('cycle_panel', input.cyclePanel)
  if (input.cycleDay) form.append('cycle_day', input.cycleDay)
  if (input.touring) form.append('touring', 'true')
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
