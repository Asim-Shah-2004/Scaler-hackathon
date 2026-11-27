const LOCALE: Record<string, string> = { 'hi-IN': 'hi-IN', 'mr-IN': 'mr-IN' }

export const SPECIALTY: Record<string, string> = {
  gynaecology: 'Gynaecologist',
  obstetrics: 'Pregnancy care',
  endocrinology: 'Hormone specialist',
  fertility: 'Fertility specialist',
  mental_health: 'Counsellor',
  nutrition: 'Dietitian',
  general: 'General physician',
}

export function when(iso: string | undefined | null, language?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso)
  const locale = LOCALE[language ?? ''] ?? 'en-IN'
  const day = date.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })
  if (iso.length <= 10) return day
  return `${day}, ${date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}`
}

export function ago(iso: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (seconds < 60) return 'just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`
  return `${Math.floor(seconds / 86400)} d ago`
}

export function time12(value: string): string {
  const [hour, minute] = value.split(':').map(Number)
  if (Number.isNaN(hour)) return value
  const suffix = hour >= 12 ? 'PM' : 'AM'
  return `${((hour + 11) % 12) + 1}:${String(minute || 0).padStart(2, '0')} ${suffix}`
}

export function todayIso(): string {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export function label(key: string): string {
  return key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
}
