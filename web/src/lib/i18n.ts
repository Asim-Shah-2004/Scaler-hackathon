import { en, type StringKey, type Strings } from '../locales/en'

const files = import.meta.glob<Partial<Strings>>('../locales/*.json', { eager: true, import: 'default' })

const LOCALES: Record<string, Partial<Strings>> = Object.fromEntries(
  Object.entries(files).map(([path, value]) => [path.replace(/^.*\/(.+)\.json$/, '$1'), value]),
)

export type { Strings, StringKey }

export function strings(language: string | null | undefined): Strings {
  return { ...en, ...(LOCALES[language ?? ''] ?? {}) }
}

export function fmt(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => String(values[name] ?? match))
}

export function suggestions(t: Strings): string[] {
  return [t.suggest1, t.suggest2, t.suggest3, t.suggest4, t.suggest5, t.suggest6]
}

export function hasLocale(language: string): boolean {
  return language === 'en-IN' || language in LOCALES
}
