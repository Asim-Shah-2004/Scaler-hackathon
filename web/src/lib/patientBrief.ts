import type { BodyMark, CareNote, Home } from './types'
import type { Strings } from './i18n'

export type BriefSection = { id: string; heading: string; lines: string[]; table?: { columns: string[]; rows: string[][] }; image?: HTMLCanvasElement }

export function whatsappNumber(value: string): string | undefined {
  let digits = value.replace(/\D/g, '')
  if (value.trim().startsWith('+')) return /^[1-9]\d{7,14}$/.test(digits) ? digits : undefined
  if (digits.startsWith('00')) return /^[1-9]\d{7,14}$/.test(digits.slice(2)) ? digits.slice(2) : undefined
  if (/^0?[6-9]\d{9}$/.test(digits)) digits = '91' + digits.slice(-10)
  return /^91\d{10}$/.test(digits) ? digits : undefined
}

export function patientSections(data: Home, notes: CareNote[], marks: BodyMark[], t: Strings): BriefSection[] {
  const { profile } = data
  const genders = { female: t.genderFemale, male: t.genderMale, other: t.genderOther, undisclosed: '' }
  const sections: BriefSection[] = [
    { id: 'identity', heading: t.profileTitle, lines: [
      profile.name, profile.age ? [t.age, profile.age].join(' · ') : '', profile.city,
      profile.gender ? genders[profile.gender] : '',
    ].filter((value): value is string => Boolean(value)) },
    { id: 'preferences', heading: t.setupPreferences, lines: profile.profile_preferences ?? [] },
    { id: 'symptoms', heading: t.bodyMap, lines: marks.slice(0, 6).map(mark => mark.created_at.slice(0, 10) + ' · ' + mark.region.replaceAll('_', ' ')) },
    { id: 'cycle', heading: t.toolCycle, lines: profile.gender === 'male' ? [] : data.periods.slice(0, 6).map(item =>
      [item.start_date, item.end_date, item.flow, item.pain == null ? '' : t.pain + ' ' + item.pain + '/10'].filter(Boolean).join(' · ')) },
    { id: 'documents', heading: t.savedDocuments, lines: notes.filter(note => note.kind !== 'question').slice(0, 8).flatMap(note => [
      note.created_at.slice(0, 10) + ' · ' + note.text.slice(0, 900),
      ...(note.measurements ?? []).slice(0, 6).map(item => [item.name, item.value, item.unit].filter(Boolean).join(' ')),
    ]) },
    { id: 'questions', heading: t.briefQuestions, lines: notes.filter(note => note.kind === 'question').slice(0, 4).map(note => note.text.slice(0, 700)) },
  ]
  return sections.filter(section => section.lines.length > 0)
}
