export function locale(language: string | null | undefined): string {
  return language && language !== 'od-IN' ? language : language === 'od-IN' ? 'or-IN' : 'en-IN'
}

export function when(iso: string | undefined | null, language?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso)
  const loc = locale(language)
  const day = date.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' })
  if (iso.length <= 10) return day
  return `${day}, ${date.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' })}`
}

export function time(value: string, language?: string | null): string {
  const [hour, minute] = value.split(':').map(Number)
  if (Number.isNaN(hour)) return value
  return new Date(2000, 0, 1, hour, minute || 0).toLocaleTimeString(locale(language), { hour: 'numeric', minute: '2-digit' })
}

export function ago(iso: string, language?: string | null): string {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000)
  const rtf = new Intl.RelativeTimeFormat(locale(language), { numeric: 'auto' })
  const abs = Math.abs(seconds)
  if (abs < 60) return rtf.format(Math.round(seconds), 'second')
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), 'hour')
  return rtf.format(Math.round(seconds / 86400), 'day')
}

export function todayIso(): string {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
