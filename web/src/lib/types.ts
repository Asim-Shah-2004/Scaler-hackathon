export type Role = 'patient' | 'coordinator' | 'asha'

export interface AshaVisit {
  id: string
  name: string
  village: string | null
  risk: 'high' | 'medium' | 'low'
  summary: string
  reply: string
  findings: string[]
  created_at: string
}

export interface Profile {
  id: string
  role: Role
  phone: string
  name?: string | null
  age?: number | null
  gender?: 'female' | 'male' | 'other' | 'undisclosed' | null
  cycle_stage?: 'tracking' | 'perimenopause' | 'menopause' | null
  city?: string | null
  lat?: number | null
  lon?: number | null
  language?: string | null
  pregnant?: boolean | null
  due_date?: string | null
  discreet?: boolean | null
  onboarded?: boolean | null
  topics?: string[] | null
  period_alias?: string | null
  profile_preferences?: string[] | null
}

export interface Facility {
  id: string
  name: string
  city: string
  kind: string
  phone: string
  specialties: string[]
  teleconsult: boolean
  distance_km: number | null
}

export interface Helpline {
  number: string
  label: string
}

export type CardType =
  | 'concern'
  | 'appointment'
  | 'reminder'
  | 'period'
  | 'barrier'
  | 'callback'
  | 'referral'
  | 'info'
  | 'emergency'
  | 'profile'

export interface Card {
  id: string
  type: CardType
  status: 'proposed' | 'confirmed' | 'dismissed' | 'done' | 'undone'
  needs_confirm: boolean
  title: string
  lines: { k: string; v: string | number | boolean }[]
  data: Record<string, unknown> & { facility?: Facility; slot?: string }
  options?: string[]
  slots?: string[]
  consent?: string
  helplines?: Helpline[]
  result?: Record<string, unknown>
  created_at: string
}

export interface Appointment {
  id: string
  slot: string
  facility_name: string
  facility_phone?: string
  specialty: string
  mode: 'in_person' | 'teleconsult'
  status: string
  clinic_status?: 'calling' | 'confirmed' | 'declined' | 'no_answer' | 'failed'
  clinic_attempts?: number
  clinic_started_at?: string
}

export interface Reminder {
  id: string
  kind: string
  title: string
  times: string[]
  days?: number | null
  on?: string | null
  specialty?: string
  facility?: string
  created_at: string
}

export interface Period {
  id: string
  start_date: string
  end_date?: string | null
  flow?: string | null
  pain?: number | null
}

export type CyclePanel = 'calendar' | 'diary' | 'patterns' | 'pregnancy' | 'checkin'

export interface CycleDayDraft {
  symptoms: string[]
  mood: 'calm' | 'low' | 'anxious' | 'irritable' | 'happy' | null
  energy: number | null
  sleep_hours: number | null
  pain: number | null
  flow: 'none' | 'spotting' | 'light' | 'medium' | 'heavy' | null
  temperature_c: number | null
  weight_kg: number | null
  water_ml: number | null
  activity: string
  medication: string
  cervical_observation: string
  ovulation_test: 'negative' | 'positive' | 'unclear' | null
  pregnancy_test: 'negative' | 'positive' | 'unclear' | null
  note: string
}

export interface CycleDay extends CycleDayDraft { day: string }

export interface CycleSummary {
  logged: number
  status: 'empty' | 'regular' | 'irregular'
  average_cycle_days?: number
  last_start?: string
  next_start?: string
  days_until_next?: number
  cycle_day?: number | null
  fertile_window?: [string, string]
  irregular?: boolean
}

export interface TimelineEvent {
  id: string
  kind: string
  title: string
  detail: string
  created_at: string
  visit_id?: string
}

export interface Referral {
  id: string
  facility_name: string
  specialty: string
  status: string
}

export interface Home {
  profile: Profile
  pending_cards: Card[]
  appointments: Appointment[]
  reminders: Reminder[]
  cycle: CycleSummary
  periods: Period[]
  timeline: TimelineEvent[]
  care: { open_requests: number; in_progress: number; referrals: Referral[]; coordinators?: string[] }
}

export interface Language {
  code: string
  name: string
  native: string
}

export interface AppConfig {
  vapi_enabled?: boolean
  vapi_public_key?: string
  vapi_assistant_id?: string
  vapi_phone_number?: string | null
  maps_browser_key?: string
  firebase: { apiKey: string; authDomain: string; projectId: string; appId: string } | null
  demo_login: boolean
  demo_phones: string[]
  voice: { stt: boolean; tts: boolean; assistant: boolean; realtime?: boolean }
  languages: Language[]
}

export interface ClinicDoctorPreferences {
  selected_id: string | null
  doctors: { id: string; phone_ending: string; is_default: boolean }[]
}

export type TurnEvent =
  | { type: 'prepare_doctor_note_send' }
  | { type: 'transcript'; text: string; ms?: number | null }
  | { type: 'text'; index: number; text: string }
  | { type: 'audio'; index: number; mime: string; data: string | null }
  | { type: 'card'; card: Card }
  | { type: 'profile'; profile: Partial<Profile> }
  | { type: 'error'; code: string; message: string }
  | { type: 'ui'; action: UiAction }
  | { type: 'done'; timings: Record<string, number> }

export interface Task {
  id: string
  user_id: string
  kind: string
  status: 'open' | 'in_progress' | 'done'
  priority: 'critical' | 'high' | 'medium' | 'low'
  title: string
  detail: string
  clinic_status?: Appointment['clinic_status']
  clinic_summary?: string
  created_at: string
  updated_at: string
  patient: {
    name: string
    phone?: string
    phone_masked: string
    city?: string | null
    language?: string | null
    age?: number | null
    pregnant?: boolean | null
  }
  assigned_name?: string | null
  notes: { by: string; text: string }[]
}

export type BodyRegion = 'head' | 'neck' | 'chest' | 'upper_abdomen' | 'lower_abdomen' | 'pelvis' | 'left_side' | 'right_side' | 'upper_back' | 'lower_back' | 'arm' | 'leg' | 'other'
export type BodyPoint = { region: BodyRegion; x: number; y: number; z: number }
export type BodyEdit = 'up' | 'down' | 'left' | 'right' | 'undo' | 'redo' | 'zoom_in' | 'zoom_out'
export type LessonTopic = 'fibroids' | 'pcos' | 'anaemia' | 'endometriosis' | 'menopause' | 'cycle' | 'pelvis' | 'urinary' | 'pregnancy' | 'breast' | 'screening'
export type AnatomyAction = 'previous' | 'next' | 'read' | 'open' | 'rotate' | 'zoom_in' | 'zoom_out' | 'mark' | 'mark_bladder' | 'mark_uterus' | 'mark_ovaries'
export type WorkspacePanel = 'body' | 'documents' | 'research' | 'providers' | 'summary'
export type BodyMark = { region: BodyRegion; x?: number; y?: number; z?: number; id: string; created_at: string; note?: string | null; severity?: number | null; source?: string }
export type Measurement = { name: string; value: string; unit: string; source: string }
export type CareNote = {
  updated_at?: string
  id: string
  kind: 'prescription' | 'report' | 'bill' | 'question'
  text: string
  created_at: string
  measurements?: Measurement[]
  has_source?: boolean
  visit_id?: string | null
}
export type ProviderSpecialty = 'gynaecology' | 'obstetrics' | 'endocrinology' | 'fertility' | 'mental_health' | 'nutrition' | 'general'
export type ProviderSearchContext = {
  directory: 'doctor' | 'clinic'
  state: 'searching' | 'ready' | 'error'
  city: string
  count: number
  names: string[]
}
export type ProviderListing = {
  id: string
  name: string
  address: string | null
  maps_url?: string
  rating?: number
  rating_count?: number
  price_level?: string
  location?: { latitude: number; longitude: number }
}
type PlaceAuthor = { displayName: string; uri?: string }
type PlaceMoney = { currencyCode?: string; units?: string; nanos?: number }
export type ProviderDetails = {
  phone: string | null
  website: string | null
  hours: string[]
  wheelchair_entrance: boolean | null
  photo?: { name: string; authorAttributions?: PlaceAuthor[] }
  price_range?: { startPrice?: PlaceMoney; endPrice?: PlaceMoney }
  reviews?: { name: string; rating: number; text?: { text: string }; authorAttribution: PlaceAuthor; relativePublishTimeDescription?: string }[]
}

export type DocumentKind = 'report' | 'prescription' | 'bill'
export interface DocumentSection {
  heading: string
  text: string
  columns: string[]
  rows: string[][]
}
export interface DocumentDraft {
  title: string
  sections: DocumentSection[]
}

export interface GlanceReminder { title: string; kind: string; times: string[]; taken: boolean; today: boolean }
export interface GlanceVisit { specialty: string; slot?: string; status?: string; clinic?: string; reason?: string }
export interface Glance {
  kind: 'reminders' | 'visits' | 'cycle' | 'care' | 'benefits' | 'today' | 'checkups'
  screen?: string
  date: string
  steps: { label: string; say: string }[]
  reminders?: GlanceReminder[]
  visits?: GlanceVisit[]
  cycle?: CycleSummary | null
  care?: { open_requests: number; in_progress: number; coordinators: string[]; referrals: unknown[] }
  pending?: number
  total_inr?: number
  schemes?: { name: string; benefit: string; amount_inr?: number | null }[]
  possible?: number
  age?: number | null
  checkups?: { name: string; when: string; say: string }[]
  source?: string
}

export interface Visual {
  title: string
  style: 'bars' | 'steps' | 'compare' | 'checklist' | 'facts'
  intro?: string | null
  items: { label: string; value?: string | null; share?: number | null; note?: string | null }[]
  source?: string | null
  next: { label: string; say: string }[]
}

export interface CarePose {
  id: string
  name: string
  sanskrit: string
  hold: string
  minutes: number
  steps: string[]
  benefit: string
  caution?: string | null
}

export interface CarePath {
  concern: string
  focus: 'all' | 'yoga' | 'remedies' | 'food'
  title: string
  remedies: string[]
  eat: string[]
  limit: string[]
  yoga: { minutes: number; poses: CarePose[]; skipped: string[]; why_skipped?: string | null }
  doctor_if: string[]
  specialty: string
  meal_goal: string
}

export interface CareMatch {
  id: string
  concern: string
  best: ProviderListing & { distance_km?: number | null; phone?: string | null }
  reasons: string[]
  others: (ProviderListing & { distance_km?: number | null })[]
  listings: ProviderListing[]
  steps: { kind: string; title: string; outcome?: string | null; status: string }[]
}

export interface Insight {
  topic: string
  title: string
  line: string
  stats: { value: string; label: string; share: number; source: string; url: string }[]
  asks: string[]
  signs: string[]
  steps: { label: string; say: string }[]
}

export interface PlanStep {
  kind: 'concern' | 'visit' | 'reminder' | 'meal' | 'message' | 'whatsapp'
  title: string
  outcome: string
  status: 'done' | 'calling' | 'ready' | 'sending' | 'skipped' | 'failed'
  draft?: string
  goal?: string
  slot?: string
  times?: string[]
}

export interface CarePlan {
  id: string
  goal: string
  steps: PlanStep[]
  created_at: string
}

export type UiAction =
  | { type: 'navigate'; reminder_title?: string; reminder_day?: string; reminder_time?: string; city?: string; meal_brief?: string; nutrition_goal?: 'balanced' | 'cycle' | 'pregnancy' | 'protein'; plan_day?: string; plan_action?: 'next' | 'previous' | 'edit' | 'pick'; plan_option?: number; portions?: number; protein_target?: number; tour?: 'start' | 'next' | 'previous' | 'end'; meal?: 'breakfast' | 'lunch' | 'snack' | 'dinner'; diet?: 'vegetarian' | 'vegan' | 'eggs'; screen: 'home' | 'visits' | 'reminders' | 'cycle' | 'care' | 'clinics' | 'profile' | 'chat' | 'workspace' | 'nutrition' | 'watch' | 'benefits' | 'doctor' }
  | { type: 'open_period_log'; day?: string; end?: string; flow?: 'light' | 'medium' | 'heavy'; pain?: number }
  | { type: 'open_cycle_view'; sample_days?: number; panel?: CyclePanel; submit?: boolean; day?: string | null; month?: 'next' | 'previous' | null; draft?: Partial<CycleDayDraft> | null; remove_symptom?: 'cramps' | null }
  | { type: 'show_body_map'; region?: BodyRegion | null }
  | { type: 'edit_body_map'; operation: BodyEdit }
  | { type: 'open_document_review'; upload_kind?: DocumentKind }
  | { type: 'draft_document'; document: DocumentDraft }
  | { type: 'open_research'; topic?: LessonTopic | null; step?: AnatomyAction | null }
  | { type: 'open_provider_details'; index: number }
  | { type: 'minimise_app' }
  | { type: 'open_whatsapp' }
  | ({ type: 'show_insight' } & Insight)
  | { type: 'show_plan'; plan: CarePlan }
  | ({ type: 'show_glance' } & Glance)
  | ({ type: 'show_visual' } & Visual)
  | { type: 'show_match'; match: CareMatch }
  | ({ type: 'show_care_path' } & CarePath)
  | { type: 'draft_provider_message'; draft: string }
  | { type: 'open_care_summary' }
  | { type: 'find_providers'; specialty: ProviderSpecialty; city?: string | null }
  | { type: 'set_language'; language: string }
  | { type: 'set_discreet'; on: boolean }
  | { type: 'start_tour' }
  | { type: 'new_chat' }
  | { type: 'end_conversation' }

export type Scheme = { id: string; name: string; short: string; level: string; category: string; benefit: string; amount_inr: number | null; documents: string[]; how_to_apply: string; helpline: string | null; source_url: string; conditions: string | null; needs: string[]; status: string }
export type Benefits = { eligible: Scheme[]; possible: Scheme[]; total_inr: number; ask: string[]; state: string | null }
export type DoctorNote = { chief_complaint: string; history: string[]; red_flags: string[]; medications: string[]; cycle: string | null; reports: string[]; questions: string[]; her_words: string; text: string; created_at: string }

export type PregnancyStage = { week: number; fruit: string; length_cm: number; weight_g: number | null; baby: string; body: string; todo: string[] }
export type Pregnancy = { pregnant: boolean; due_date: string | null; week: number | null; stage: PregnancyStage | null; stages: PregnancyStage[]; danger_signs: string[]; sources: string[] }

export type ClinicNoteApproval = { doctor_id: string; mode: "auto" | "request"; expires_at: number }
