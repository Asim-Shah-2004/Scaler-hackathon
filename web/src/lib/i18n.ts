import { en, type StringKey, type Strings } from '../locales/en'

const files = import.meta.glob<Partial<Strings>>('../locales/*.json', { eager: true, import: 'default' })

const LOCALES: Record<string, Partial<Strings>> = Object.fromEntries(
  Object.entries(files).map(([path, value]) => [path.replace(/^.*\/(.+)\.json$/, '$1'), value]),
)

export type { Strings, StringKey }

export function strings(language: string | null | undefined): Strings {
  return { ...en, ...(LOCALES[language ?? ''] ?? {}) }
}

const PERIOD_WORDS = /\b(?:menstrual periods?|menstrual cycles?|menstruation|menses|periods?)\b|पीरियड(?:्स)?|माहवारी|मासिक धर्म|पिरियड|मासिक पाळी|மாதவிடாய்|পিরিয়ড(?:ের)?|মাসিক|పీరియడ్|నెలసరి|ಪೀರಿಯಡ್|ಮುಟ್ಟು|മാസവ[ാ]?രി|ആർത്തവം|પીરિયડ(?:નું)?|માસિક|ਪੀਰੀਅਡ|ਮਾਹਵਾਰੀ|ପିରିଅଡ୍|ଋତୁସ୍ରାବ/gi
const KEEP = new Set<string>(['setupAlias', 'setupAliasBody'])

export function privateStrings(base: Strings, alias?: string | null): Strings {
  const word = alias?.trim()
  if (!word) return base
  return Object.fromEntries(Object.entries(base).map(([key, value]) => [key, KEEP.has(key) ? value : value.replace(PERIOD_WORDS, word)])) as Strings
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
