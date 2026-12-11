import { Capacitor, registerPlugin } from '@capacitor/core'
import { openWhatsApp } from '../components/WhatsappConnection'
import { Orb } from '../components/Orb'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../state'
import { haptic } from './haptics'
import { confirmationText, markConfirmation, pendingConfirmation } from './clinicConfirmation'
import type { CareMatch, CarePath, CarePlan, DocumentDraft, DocumentKind, Glance, Insight, Profile, UiAction, Visual } from './types'
import { useConversation } from './useConversation'

type Conversation = ReturnType<typeof useConversation>

interface Session {
  convo: Conversation
  active: boolean
  begin: () => void
  end: () => void
  onUi: (action: UiAction) => void | Promise<boolean>
  documentDraft?: DocumentDraft
  getDocument: () => DocumentDraft | undefined
  setDocumentDraft: (draft?: DocumentDraft) => void
  uploadKind?: DocumentKind
  closeUpload: () => void
  insight?: Insight
  glance?: Glance
  closeGlance: () => void
  visual?: Visual
  closeVisual: () => void
  match?: CareMatch
  closeMatch: () => void
  carePath?: CarePath
  closeCarePath: () => void
  plan?: CarePlan
  setPlan: (plan?: CarePlan) => void
  closeInsight: () => void
}

const VoicePreview = registerPlugin<{
  setActive(input: { active: boolean }): Promise<{ available: boolean }>
  enterPreview(): Promise<{ available: boolean }>
  openWhatsApp(): Promise<{ available: boolean }>
}>('VoicePreview')

const Context = createContext<Session | null>(null)

export function VoiceSessionProvider({ children, onUi }: { children: ReactNode; onUi: (action: UiAction) => void | Promise<boolean> }) {
  const { t, language, profile, setProfile, getView, refresh, config, open, toast, home } = useApp()
  const [active, setActive] = useState(false)
  const [floating, setFloating] = useState(false)
  const [documentDraft, updateDocument] = useState<DocumentDraft>()
  const documentRef = useRef<DocumentDraft | undefined>(undefined)
  const [uploadKind, setUploadKind] = useState<DocumentKind>()
  const closeUpload = useCallback(() => setUploadKind(undefined), [])
  const [insight, setInsight] = useState<Insight>()
  const [plan, setPlan] = useState<CarePlan>()
  const [glance, setGlance] = useState<Glance>()
  const glanceKind = useRef<string | undefined>(undefined)
  glanceKind.current = glance?.kind
  const closeGlance = useCallback(() => setGlance(undefined), [])
  const [visual, setVisual] = useState<Visual>()
  const closeVisual = useCallback(() => setVisual(undefined), [])
  const [match, setMatch] = useState<CareMatch>()
  const closeMatch = useCallback(() => setMatch(undefined), [])
  const [carePath, setCarePath] = useState<CarePath>()
  const closeCarePath = useCallback(() => setCarePath(undefined), [])
  const clearPanels = useCallback(() => { setInsight(undefined); setGlance(undefined); setVisual(undefined); setMatch(undefined); setPlan(undefined); setCarePath(undefined) }, [])
  const closeInsight = useCallback(() => setInsight(undefined), [])
  const setDocumentDraft = useCallback((draft?: DocumentDraft) => {
    documentRef.current = draft
    updateDocument(draft)
  }, [])
  const getDocument = useCallback(() => documentRef.current, [])
  const endAfterReply = useRef(false)
  const latestProfile = useRef(profile)
  latestProfile.current = profile
  const onProfile = useCallback(
    (patch: Partial<Profile>) => {
      if (!latestProfile.current) return
      latestProfile.current = { ...latestProfile.current, ...patch }
      setProfile(latestProfile.current)
    },
    [setProfile],
  )
  const handleUi = useCallback(
    (action: UiAction) => {
      haptic.press()
      if (action.type === 'draft_document') {
        closeUpload()
        setDocumentDraft(action.document)
        return
      }
      if (action.type === 'open_document_review' && action.upload_kind && getView().overlay?.kind === 'voice') {
        setUploadKind(action.upload_kind)
        return
      }
      if (action.type === 'show_insight') {
        const { type: _, ...rest } = action
        clearPanels()
        setInsight(rest)
        return
      }
      if (action.type === 'show_glance') {
        const { type: _, ...rest } = action
        clearPanels()
        setGlance(rest)
        return
      }
      if (action.type === 'show_visual') {
        const { type: _, ...rest } = action
        clearPanels()
        setVisual(rest)
        return
      }
      if (action.type === 'show_care_path') {
        const { type: _, ...rest } = action
        clearPanels()
        setCarePath(rest)
        return
      }
      if (action.type === 'show_match') {
        clearPanels()
        setMatch(action.match)
        return
      }
      if (action.type === 'navigate') setGlance(undefined)
      if (action.type === 'show_plan') {
        clearPanels()
        setPlan(action.plan)
        return
      }
      if (action.type === 'end_conversation') endAfterReply.current = true
      if (action.type === 'minimise_app') {
        open(null)
        if (Capacitor.getPlatform() === 'android') {
          void VoicePreview.enterPreview().then(({ available }) => {
            if (!available) toast(t.voicePreviewUnavailable)
          }).catch(() => toast(t.voicePreviewUnavailable))
        }
        return
      }
      if (action.type === 'open_whatsapp') {
        if (Capacitor.getPlatform() === 'android') {
          void VoicePreview.openWhatsApp().then(async ({ available }) => {
            if (!available) await openWhatsApp('https://web.whatsapp.com/')
          }).catch(() => openWhatsApp('https://web.whatsapp.com/').catch(() => toast(t.networkProblem)))
        } else void openWhatsApp('https://web.whatsapp.com/').catch(() => toast(t.networkProblem))
        return
      }
      return onUi(action)
    },
    [clearPanels, closeUpload, getView, onUi, open, setDocumentDraft, t.networkProblem, t.voicePreviewUnavailable, toast],
  )
  const convo = useConversation({ language, t, speak: true, preloadFillers: active, realtime: config?.voice.realtime, onProfile, onUi: handleUi, getView, getDocument, getGlance: () => glanceKind.current })
  const clear = convo.reset
  const announce = convo.announce

  useEffect(() => {
    if (!active || !home || profile?.discreet || document.hidden) return
    const confirmation = pendingConfirmation(home, 'voice')
    if (confirmation && announce(confirmationText(confirmation.detail, language, t.clinicVoiceConfirmed))) {
      markConfirmation('voice', confirmation.id)
    }
  }, [active, announce, convo.phase, home, language, profile?.discreet, t.clinicVoiceConfirmed])

  const begin = useCallback(() => {
    window.sessionStorage.removeItem('cr.voiceClosed')
    setActive(true)
  }, [])

  const end = useCallback(() => {
    window.sessionStorage.setItem('cr.voiceClosed', 'true')
    endAfterReply.current = false
    clear()
    closeUpload()
    clearPanels()
    setActive(false)
  }, [clear, closeUpload])

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return
    void VoicePreview.setActive({ active }).catch(() => undefined)
    return () => { void VoicePreview.setActive({ active: false }).catch(() => undefined) }
  }, [active])

  useEffect(() => {
    const onWindow = (event: Event) => {
      const mode = (event as CustomEvent<string>).detail
      setFloating(mode === 'floating')
      if (mode === 'hidden') end()
    }
    window.addEventListener('sakhi-voice-window', onWindow)
    return () => window.removeEventListener('sakhi-voice-window', onWindow)
  }, [end])

  useEffect(() => {
    const pause = () => {
      if (document.hidden) end()
    }
    document.addEventListener('visibilitychange', pause)
    return () => document.removeEventListener('visibilitychange', pause)
  }, [end])

  const saved = convo.items.filter((item) => item.kind === 'card').length
  useEffect(() => {
    if (saved) refresh().catch(() => undefined)
  }, [saved, refresh])

  useEffect(() => {
    if (endAfterReply.current && (convo.phase === 'idle' || convo.phase === 'listening')) end()
    if (active && convo.phase === 'listening') haptic.tap()
  }, [convo.phase, end, active])

  const value = useMemo<Session>(
    () => ({ convo, active, begin, end, onUi: handleUi, documentDraft, getDocument, setDocumentDraft, uploadKind, closeUpload, insight, glance, closeGlance, visual, closeVisual, match, closeMatch, carePath, closeCarePath, plan, setPlan, closeInsight }),
    [convo, active, begin, end, handleUi, documentDraft, getDocument, setDocumentDraft, uploadKind, closeUpload, insight, glance, closeGlance, visual, closeVisual, match, closeMatch, carePath, closeCarePath, plan, closeInsight],
  )
  const label = { idle: t.statusIdle, listening: t.statusListening, thinking: t.statusThinking, speaking: t.statusSpeaking }
  return <Context.Provider value={value}>
    {children}
    {floating && <div className="voice-floating-preview" role="status">
      <Orb size={120} level={convo.level} speaking={convo.phase === 'speaking'} />
      <p>{label[convo.phase]}</p>
    </div>}
  </Context.Provider>
}

export function useVoiceSession(): Session {
  const value = useContext(Context)
  if (!value) throw new Error('useVoiceSession outside VoiceSessionProvider')
  return value
}
