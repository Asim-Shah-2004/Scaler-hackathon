import type { AppView } from '../state'
import { api } from './api'
import { offlineDraft } from './offlineQwen'
import { layaNavigation } from './offlineLaya'
import { todayIso } from './format'
import type { Strings } from './i18n'
import type { Profile, UiAction } from './types'

type Result = { action?: UiAction; text: string }

const navigation = [
  { words: /^(?:open (?:my |the )?|show (?:me )?(?:my |the )?)?(?:cycle|period tracker|calendar|kalender|calender|कैलेंडर|मासिक धर्म|दिनदर्शिका|ক্যালেন্ডার|நாட்காட்டி|క్యాలెండర్|ಕ್ಯಾಲೆಂಡರ್|കലണ്ടർ|કૅલેન્ડર|ਕੈਲੰਡਰ|କ୍ୟାଲେଣ୍ଡର)$/iu, action: { type: 'open_cycle_view', panel: 'calendar' } },
  { words: /^(?:open (?:my |the )?|show (?:me )?(?:my |the )?)?(?:body (?:map|model)|3d (?:canvas|body(?: model)?|model)|शरीर का नक्शा)$/iu, action: { type: 'show_body_map' } },
  { words: /^(?:open (?:my |the )?|show (?:me )?(?:my |the )?)?(?:reminders|रिमाइंडर|स्मरणपत्र)$/iu, action: { type: 'navigate', screen: 'reminders' } },
  { words: /^(?:open (?:my |the )?|show (?:me )?(?:my |the )?)?(?:profile|प्रोफ़ाइल|प्रोफाइल)$/iu, action: { type: 'navigate', screen: 'profile' } },
  { words: /^(?:open (?:my |the )?|show (?:me )?(?:my |the )?)?chat$/iu, action: { type: 'navigate', screen: 'chat' } },
  { words: /^(?:open |go to )?(?:home|home screen)$/iu, action: { type: 'navigate', screen: 'home' } },
] satisfies { words: RegExp; action: UiAction }[]

const localOpen = /^(?:खोलो|दिखाओ|उघडा|दाखवा|খুলুন|দেখান|திற|காட்டு|తెరువు|చూపించు|ತೆರೆಯಿರಿ|ತೋರಿಸಿ|തുറക്കൂ|കാണിക്കൂ|ખોલો|બતાવો|ਖੋਲ੍ਹੋ|ਦਿਖਾਓ|ଖୋଲନ୍ତୁ|ଦେଖାନ୍ତୁ)\s+|\s+(?:खोलो|दिखाओ|उघडा|दाखवा|খুলুন|দেখান|திற|காட்டு|తెరువు|చూపించు|ತೆರೆಯಿರಿ|ತೋರಿಸಿ|തുറക്കൂ|കാണിക്കൂ|ખોલો|બતાવો|ਖੋਲ੍ਹੋ|ਦਿਖਾਓ|ଖୋଲନ୍ତୁ|ଦେଖାନ୍ତୁ)$/gu

const draftWords = /^(?:write|draft|summarize|rewrite|translate)\b|लिखो|लिखें|सारांश|अनुवाद|লিখুন|সারাংশ|অনুবাদ|எழுது|சுருக்கம்|மொழிபெயர்|రాయండి|సారాంశం|అనువదించు|ಬರೆಯಿರಿ|ಸಾರಾಂಶ|ಅನುವಾದ|എഴുതൂ|സംഗ്രഹം|വിവർത്തനം|લખો|સારાંશ|અનુવાદ|ਲਿਖੋ|ਸਾਰ|ਅਨੁਵਾਦ|ଲେଖନ୍ତୁ|ସାରାଂଶ|ଅନୁବାଦ/iu

function localizedScreen(input: string, t: Strings): UiAction | undefined {
  const explicit = input.replace(localOpen, '').trim().normalize('NFC').toLowerCase()
  const screens: [string[], UiAction][] = [
    [[t.cycleTitle, t.toolCycle], { type: 'open_cycle_view', panel: 'calendar' }],
    [[t.bodyMap], { type: 'show_body_map' }],
    [[t.remindersTitle, t.toolReminders], { type: 'navigate', screen: 'reminders' }],
    [[t.profileTitle], { type: 'navigate', screen: 'profile' }],
  ]
  return screens.find(([labels]) => labels.some(label => label.normalize('NFC').toLowerCase() === explicit))?.[1]
}

export function dateTarget(text: string) {
  const explicit = text.match(/^\d{4}-\d{2}-\d{2}$/)?.[0]
  if (explicit && !Number.isNaN(Date.parse(explicit)) && new Date(explicit).toISOString().slice(0, 10) === explicit) return explicit
  if (text === 'today') return todayIso()
  if (!['tomorrow', 'yesterday', 'two days ago', '2 days ago'].includes(text)) return undefined
  const day = new Date(todayIso() + 'T12:00:00Z')
  day.setUTCDate(day.getUTCDate() + (text === 'tomorrow' ? 1 : text === 'yesterday' ? -1 : -2))
  return day.toISOString().slice(0, 10)
}

export async function offlineCommand(text: string, view: AppView | undefined, profile: Profile | null, t: Strings, signal = new AbortController().signal, onPartial?: (text: string) => void): Promise<Result> {
  const input = text.trim().replace(/[.!?।]+$/u, '')
  const screen = navigation.find(item => item.words.test(input))?.action ?? localizedScreen(input, t)
  const cycleAllowed = profile?.gender !== 'male'
  if (screen && (screen.type !== 'open_cycle_view' || cycleAllowed)) return { action: screen, text: t.offlineOpened }

  const day = input.toLowerCase().match(/^(?:open|select|go to) (?:the )?(?:date )?(.+)$/)?.[1]
  const selected = day ? dateTarget(day) : undefined
  if (cycleAllowed && selected) return { action: { type: 'open_cycle_view', panel: 'calendar', day: selected }, text: t.offlineOpened }

  const period = input.toLowerCase().match(/^(?:log|record) (?:my )?period (?:on |for )?(.+)$/)?.[1]
  const start = period ? dateTarget(period) : undefined
  if (cycleAllowed && start && start <= todayIso()) {
    return { action: { type: 'open_period_log', day: start }, text: t.offlineReviewEntry }
  }

  if (view?.route === 'cycle' && view.cycleEditing && /^(?:save|submit)(?: it| (?:the |my )?(?:period|entry|diary))?$/i.test(input)) {
    return { action: { type: 'open_cycle_view', submit: true }, text: t.offlineSubmitting }
  }

  const reminder = input.match(/^remind me to (.+?) (tomorrow|today|\d{4}-\d{2}-\d{2}) at ((?:[01]\d|2[0-3]):[0-5]\d)$/i)
  if (reminder) {
    const day = dateTarget(reminder[2].toLowerCase())
    if (day) {
      await api.addReminder({ title: reminder[1], day, time: reminder[3] })
      return { action: { type: 'navigate', screen: 'reminders' }, text: t.offlineSaved }
    }
  }

  const rename = input.match(/^rename (?:my |the )?(.+?) reminder to (.+)$/i)
  if (rename?.[1] && rename[2]) {
    const { reminders } = await api.home()
    const matches = reminders.filter(item => item.title.toLowerCase() === rename[1].trim().toLowerCase())
    if (matches.length === 1) {
      await api.renameReminder(matches[0].id, rename[2].trim())
      return { action: { type: 'navigate', screen: 'reminders' }, text: t.offlineSaved }
    }
    return { text: t.offlineNameReminder }
  }

  if (view?.route === 'cycle' && cycleAllowed && /^(?:open |show )?(?:my )?diary$/i.test(input)) {
    return { action: { type: 'open_cycle_view', panel: 'diary', day: view.cycleDay }, text: t.offlineOpened }
  }
  if (draftWords.test(input)) {
    const draft = await offlineDraft(input, profile?.language ?? 'en-IN', signal, onPartial)
    if (draft) return { text: draft }
  }
  const suggested = await layaNavigation(input, view).catch(() => undefined)
  if (suggested && (suggested.type !== 'open_cycle_view' || cycleAllowed)) return { action: suggested, text: t.offlineOpened }
  return { text: t.offlineCommandHelp }
}
