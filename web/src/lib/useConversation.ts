import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppView } from '../state'
import { api, liveSpeech, streamTurn } from './api'
import { offlineCommand } from './offlineCommands'
import { isOfflineConnection, offlineEnabled } from './offlineStore'
import { offlineCapture, offlineSpoken } from './offlineVoice'
import { read } from './storage'
import type { Strings } from './i18n'
import { errorText } from './labels'
import { SpeechPlayer } from './player'
import { VoiceRecorder } from './recorder'
import type { RealtimeSpeech } from './realtimeSpeech'
import type { Card, DocumentDraft, Profile, TurnEvent, UiAction } from './types'

export type Phase = 'idle' | 'listening' | 'thinking' | 'speaking'

export type Item =
  | { id: string; kind: 'user'; text: string; past?: boolean; image?: string }
  | { id: string; kind: 'assistant'; text: string; past?: boolean }
  | { id: string; kind: 'card'; card: Card }
  | { id: string; kind: 'notice'; text: string; retry?: boolean }

interface Options {
  language: string
  t: Strings
  speak: boolean
  realtime?: boolean
  preloadFillers?: boolean
  onProfile: (profile: Partial<Profile>) => void
  onUi?: (action: UiAction) => void | Promise<boolean>
  getView?: () => AppView
  getDocument?: () => DocumentDraft | undefined
  getGlance?: () => string | undefined
}

type Input = { audio?: Blob; text?: string; local?: boolean; retried?: boolean }

let counter = 0
const key = () => `i${(counter += 1)}`

const routeClaims: [RegExp, string][] = [
  [/\bprofile\b/i, 'profile'], [/\breminders?\b/i, 'reminders'],
  [/\b(?:appointments|visits)\b/i, 'visits'], [/\b(?:cycle|calendar|diary)\b/i, 'cycle'],
  [/\bchat\b/i, 'chat'], [/\b(?:clinics?|hospitals?)\b/i, 'clinics'],
]
const directDestination = /^(?:please )?(?:open|show(?: me)?|go to|switch to) (?:my |the )?(profile|reminders|calendar|period tracker|cycle tracker|chat|visits|clinics|home|meal plans|watch data)[.!? ]*$/i

function requestedPage(text?: string) {
  const name = text?.trim().match(directDestination)?.[1].toLowerCase()
  if (name === 'calendar' || name === 'period tracker' || name === 'cycle tracker') return 'cycle'
  if (name === 'meal plans') return 'nutrition'
  if (name === 'watch data') return 'watch'
  return name
}

const openingClaim = /^(?:I (?:have |just )?(?:opened|navigated|took you to|selected|switched to)\b|(?:your|the) .{1,45}? (?:is now|is) (?:open|showing)\b)/i
const diarySaveClaim = /\bsaved\b.{0,45}\b(?:diary|period|cycle|entry)\b|\b(?:diary|period|cycle|entry)\b.{0,35}\b(?:has been|was|is) saved\b/i

function visibleNow(view?: AppView): string | undefined {
  if (!view) return undefined
  const names: Record<string, string> = { home: 'home screen', visits: 'visits', reminders: 'reminders', cycle: 'cycle tracker', care: 'care team', clinics: 'clinics map', profile: 'profile', workspace: 'care workspace', nutrition: 'meal planner', watch: 'watch data', benefits: 'benefits page', doctor: 'doctor note', chat: 'chat', voice: 'live voice screen' }
  const route = names[view.route] ?? view.route
  const page = view.route === 'workspace' && view.workspacePanel ? `${route}, ${view.workspacePanel === 'body' ? '3D body map' : view.workspacePanel}`
    : view.route === 'cycle' && view.cyclePanel ? `${route}, ${view.cyclePanel}` : route
  const kind = view.overlay?.kind
  if (kind === 'voice') return `live voice screen over the ${page}`
  if (kind === 'chat') {
    const hub = document.querySelector('.feature-hub')
    const tour = view.chatTour ? `, app tour step ${view.chatTour.step} of ${view.chatTour.total} showing ${view.chatTour.feature.replace('feature-', '')}` : ''
    return `chat${hub ? ', feature choices list' : ''}${tour}, over the ${page}`
  }
  return kind ? `${kind} over the ${page}` : page
}

export function useConversation({ language, t, speak, realtime, preloadFillers, onProfile, onUi, getView, getDocument, getGlance }: Options) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [items, setItems] = useState<Item[]>([])
  const [level, setLevel] = useState(0)
  const [heard, setHeard] = useState('')
  const [latency, setLatency] = useState<number | null>(null)
  const [handsFree, setHandsFree] = useState(speak)
  const shownLevel = useRef(0)
  const talked = useRef(false)
  const silences = useRef(0)
  const recorder = useRef(new VoiceRecorder())
  const player = useRef(new SpeechPlayer())
  const abort = useRef<AbortController | null>(null)
  const lastInput = useRef<Input | null>(null)
  const handsFreeRef = useRef(handsFree)
  const listenRef = useRef<(duringPlayback?: boolean) => void>(() => undefined)
  const capture = useRef<'normal' | 'passive' | null>(null)
  const captureRun = useRef(0)
  const userSpeaking = useRef(false)
  const streaming = useRef<RealtimeSpeech | null>(null)
  const localCapture = useRef<Awaited<ReturnType<typeof offlineCapture>> | null>(null)
  const resumeTimer = useRef(0)
  const greetingRun = useRef(0)
  handsFreeRef.current = handsFree
  player.current.language = language
  const context = useRef({ language, getView, onUi, getDocument, getGlance })
  context.current = { language, getView, onUi, getDocument, getGlance }

  useEffect(() => {
    if (!speak || !preloadFillers) return
    const lines = [t.fillerA, t.fillerB]
    let current = true
    void Promise.allSettled(lines.map((line) => api.speakUrl(line, language))).then(async (results) => {
      const urls = results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : [])
      try {
        if (current) await player.current.loadFillers(language, urls)
      } finally {
        urls.forEach((url) => URL.revokeObjectURL(url))
      }
    }).catch(() => undefined)
    return () => { current = false }
  }, [speak, preloadFillers, language, t.fillerA, t.fillerB])

  const notice = useCallback((text: string, retry = false) => {
    setItems((list) => [...list, { id: key(), kind: 'notice', text, retry }])
  }, [])

  useEffect(() => {
    const current = player.current
    const rec = recorder.current
    current.onStart = () => {
      setPhase('speaking')
      if (handsFreeRef.current) listenRef.current(true)
    }
    current.onIdle = () => {
      if (capture.current) {
        capture.current = 'normal'
        setPhase('listening')
        return
      }
      setPhase('idle')
      if (handsFreeRef.current) resumeTimer.current = window.setTimeout(() => listenRef.current(), 300)
    }
    return () => {
      window.clearTimeout(resumeTimer.current)
      captureRun.current += 1
      capture.current = null
      current.reset()
      rec.close()
      localCapture.current?.close()
      streaming.current?.close()
      abort.current?.abort()
    }
  }, [])

  const upsertCard = useCallback((card: Card) => {
    setItems((list) => {
      const index = list.findIndex((item) => item.kind === 'card' && item.card.id === card.id)
      if (index < 0) return [...list, { id: key(), kind: 'card', card }]
      const next = [...list]
      next[index] = { id: next[index].id, kind: 'card', card }
      return next
    })
  }, [])

  const handle = useCallback(
    (event: TurnEvent, assistantId: string, started: number) => {
      if (event.type === 'transcript') {
        setHeard(event.text)
        setItems((list) => [...list, { id: key(), kind: 'user', text: event.text }])
      }
      if (event.type === 'text') {
        if (speak) player.current.text(event.index, event.text)
        setItems((list) =>
          list.some((item) => item.id === assistantId)
            ? list.map((item) =>
                item.id === assistantId && item.kind === 'assistant' ? { ...item, text: `${item.text} ${event.text}` } : item,
              )
            : [...list, { id: assistantId, kind: 'assistant', text: event.text }],
        )
      }
      if (event.type === 'audio' && speak) {
        if (event.index === 0) setLatency(Math.round(performance.now() - started))
        player.current.audio(event.index, event.data)
      }
      if (event.type === 'text' && !speak && event.index === 0) setLatency(Math.round(performance.now() - started))
      if (event.type === 'card') upsertCard(event.card)
      if (event.type === 'profile') onProfile(event.profile)
      if (event.type === 'error') notice(errorText(t, event.code, event.message), true)
      if (event.type === 'ui') {
        if (event.action.type === 'set_language') {
          context.current.language = event.action.language
          player.current.language = event.action.language
        }
        return context.current.onUi?.(event.action)
      }
    },
    [notice, onProfile, speak, t, upsertCard],
  )

  const send = useCallback(
    async (input: Input) => {
      if (input.text && capture.current) {
        captureRun.current += 1
        capture.current = null
        recorder.current.stop('cancel')
        streaming.current?.close()
      }
      abort.current?.abort()
      const controller = new AbortController()
      abort.current = controller
      talked.current = true
      lastInput.current = input
      player.current.reset()
      setPhase('thinking')
      if (input.text && !input.retried) {
        setHeard(input.text)
        setItems((list) => [...list, { id: key(), kind: 'user', text: input.text! }])
      }
      const assistantId = key()
      const started = performance.now()
      let spoke = false
      let ended = false
      let appliedNavigation = false
      let skippedNavigation = false
      let cycleSaveConfirmed = false
      let confirmedRequest = requestedPage(input.text)
      let heardText = ''
      let retryText = ''
      const suppressedAudio = new Set<number>()
      const getCurrentView = context.current.getView
      const view = getCurrentView?.()
      const sentDocument = context.current.getDocument?.()
      let navigationRevision = view?.navigationRevision
      let viewRevision = view?.revision
      if (offlineEnabled && input.text && (input.local || await isOfflineConnection())) {
        const showAnswer = (text: string) => {
          setItems(list => {
            const latest = { id: assistantId, kind: 'assistant' as const, text }
            return list.some(item => item.id === assistantId)
              ? list.map(item => item.id === assistantId ? latest : item)
              : [...list, latest]
          })
        }
        try {
          if (controller.signal.aborted) return
          const result = await offlineCommand(input.text, view, read<Profile | null>('cr.profile', null), t, controller.signal, showAnswer)
          if (controller.signal.aborted) return
          if (result.action && getCurrentView?.()?.revision === viewRevision) {
            await handle({ type: 'ui', action: result.action }, assistantId, started)
          }
          showAnswer(result.text)
          if (speak) {
            setPhase('speaking')
            try {
              for await (const wav of offlineSpoken(result.text, context.current.language, controller.signal)) {
                const url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))
                try {
                  if (!controller.signal.aborted) await player.current.playUrl(url)
                } finally {
                  URL.revokeObjectURL(url)
                }
              }
            } catch {
              if (!controller.signal.aborted) notice(t.offlineSpeechUnavailable)
            }
          }
        } catch {
          if (!controller.signal.aborted) notice(t.networkProblem)
        } finally {
          if (!controller.signal.aborted) {
            setPhase('idle')
            if (handsFreeRef.current) resumeTimer.current = window.setTimeout(() => listenRef.current(), 300)
          }
        }
        return
      }
      const filler = speak && input.audio ? window.setTimeout(() => player.current.playFiller(), 380) : 0
      const deadline = window.setTimeout(() => {
        if (controller.signal.aborted) return
        controller.abort()
        notice(t.networkProblem, true)
        if (spoke && speak) player.current.finish()
        else {
          player.current.reset()
          setPhase('idle')
        }
      }, 18000)
      try {
        for await (const event of streamTurn(
          {
            ...input,
            documentDraft: sentDocument,
            language: context.current.language,
            speak,
            screen: view?.overlay?.kind ?? view?.route,
            underlyingScreen: view?.route,
            bodyRegion: view?.route === 'workspace' ? view.bodyRegion : undefined,
            workspacePanel: view?.route === 'workspace' ? view.workspacePanel : undefined,
            providerSearch: view?.route === 'clinics' ? view.providerSearches?.clinic
              : view?.route === 'workspace' && view.workspacePanel === 'providers' ? view.providerSearches?.doctor
                : view?.latestProviderDirectory ? view.providerSearches?.[view.latestProviderDirectory] : undefined,
            anatomyTopic: view?.route === 'workspace' && view.workspacePanel === 'research' ? view.anatomyTopic : undefined,
            anatomyModel: view?.route === 'workspace' && view.workspacePanel === 'research' ? view.anatomyModel : undefined,
            cyclePanel: view?.route === 'cycle' ? view.cyclePanel : undefined,
            cycleDay: view?.route === 'cycle' ? view.cycleDay : undefined,
            voiceSetup: view?.overlay?.kind === 'voice' && Boolean(view.overlay.welcome),
            chatTour: view?.overlay?.kind === 'chat' ? view.chatTour : undefined,
            cycleEditing: view?.route === 'cycle' ? view.cycleEditing : undefined,
            visible: visibleNow(view),
            glance: context.current.getGlance?.(),
          },
          controller.signal,
        )) {
          if (controller.signal.aborted) break
          if (event.type === 'prepare_doctor_note_send') {
            window.clearTimeout(deadline)
            let message = t.whatsappSendFailed
            const signal = controller.signal
            try {
              const [{ note }, marks, { buildDoctorNotePdf }] = await Promise.all([
                api.doctorNote(),
                api.bodyMarks().catch(() => []),
                import('./doctorNotePdf'),
              ])
              if (note && !signal.aborted) {
                const pdf = await buildDoctorNotePdf(note, marks, t, context.current.language)
                await api.saveDoctorNotePdf(note.created_at, pdf.output('blob'), signal)
                await api.sendToWhatsapp('doctor_note', signal)
                message = t.whatsappSubmitted
              }
            } catch {
              message = t.whatsappSendFailed
            }
            if (signal.aborted) break
            spoke = true
            handle({ type: 'text', index: 0, text: message }, assistantId, started)
            continue
          }
          if (event.type === 'text') window.clearTimeout(deadline)
          if (event.type === 'transcript') {
            if (input.text) continue
            heardText = event.text
            confirmedRequest = requestedPage(event.text)
          }
          if (event.type === 'error' && event.code === 'llm_unavailable' && !input.retried && !spoke && (input.text || heardText)) {
            retryText = input.text || heardText
            ended = true
            continue
          }
          if (event.type === 'audio' || event.type === 'error') window.clearTimeout(filler)
          if (event.type === 'text') {
            spoke = true
            const claim = event.text.trim()
            const expected = routeClaims.find(([pattern]) => pattern.test(claim))?.[1]
            const visible = getCurrentView?.()
            const wrongRoute = expected && expected !== (visible?.overlay?.kind ?? visible?.route)
            if ((openingClaim.test(claim) && (!appliedNavigation || skippedNavigation || wrongRoute)) ||
              (diarySaveClaim.test(claim) && !cycleSaveConfirmed)) {
              suppressedAudio.add(event.index)
              handle({ ...event, text: t.actionContextChanged }, assistantId, started)
              if (speak) {
                player.current.text(event.index, '')
                player.current.audio(event.index, null)
              }
              continue
            }
          }
          if (event.type === 'audio' && suppressedAudio.has(event.index)) continue
          if (event.type === 'done' || event.type === 'error') ended = true
          if (event.type === 'ui' && event.action.type === 'draft_document' && context.current.getDocument?.() !== sentDocument) {
            notice(t.actionContextChanged)
            continue
          }
          if (event.type === 'ui' && ['new_chat', 'navigate', 'open_period_log', 'open_cycle_view', 'start_tour', 'show_body_map', 'edit_body_map', 'open_document_review', 'open_research', 'open_care_summary', 'find_providers', 'open_provider_details', 'draft_provider_message', 'minimise_app', 'open_whatsapp'].includes(event.action.type)) {
            const currentView = getCurrentView?.()
            const destination = event.action.type === 'navigate' ? event.action.screen
              : event.action.type === 'open_period_log' || event.action.type === 'open_cycle_view' ? 'cycle'
                : undefined
            if ((confirmedRequest && destination && destination !== confirmedRequest) ||
              currentView?.navigationRevision !== navigationRevision) {
              skippedNavigation = true
              notice(t.actionContextChanged)
              continue
            }
            const targetedEdit = event.action.type === 'edit_body_map'
              || (event.action.type === 'open_cycle_view' && (event.action.submit || (event.action.draft && !event.action.day)))
            if (targetedEdit && currentView?.revision !== viewRevision) {
              skippedNavigation = true
              notice(t.actionContextChanged)
              continue
            }
            if (event.action.type === 'open_provider_details' && currentView?.route !== 'clinics' &&
              !(currentView?.route === 'workspace' && currentView.workspacePanel === 'providers')) {
              skippedNavigation = true
              notice(t.actionContextChanged)
              continue
            }
            const painted = handle(event, assistantId, started)
            appliedNavigation = true
            navigationRevision = getCurrentView?.().navigationRevision
            const appliedRevision = navigationRevision
            const applied = painted ? await painted : await new Promise<void>(resolve => window.setTimeout(resolve, 0))
            if (applied === false) {
              skippedNavigation = true
              notice(t.actionContextChanged)
            }
            if (event.action.type === 'open_cycle_view' && event.action.submit) cycleSaveConfirmed = applied === true
            if (getCurrentView?.().navigationRevision === appliedRevision) viewRevision = getCurrentView?.().revision
            continue
          }
          handle(event, assistantId, started)
        }
        if (!ended && !controller.signal.aborted) notice(t.networkProblem, true)
      } catch (error) {
        if ((error as Error).name === 'AbortError') return
        if (!controller.signal.aborted) notice(t.networkProblem, true)
      } finally {
        window.clearTimeout(filler)
        window.clearTimeout(deadline)
      }
      if (controller.signal.aborted) return
      if (retryText) return send({ text: retryText, retried: true })
      if (spoke && speak) player.current.finish()
      else {
        player.current.reset()
        setPhase('idle')
        if (handsFreeRef.current) resumeTimer.current = window.setTimeout(() => listenRef.current(), 300)
      }
    },
    [handle, notice, speak, t],
  )

  const interruptReply = useCallback(() => {
    greetingRun.current += 1
    abort.current?.abort()
    player.current.reset()
  }, [])

  const listen = useCallback(async (duringPlayback = false) => {
    window.clearTimeout(resumeTimer.current)
    if (capture.current) return
    if (!recorder.current.supported) {
      if (!duringPlayback) notice(t.micMissing)
      return
    }
    const run = ++captureRun.current
    capture.current = duringPlayback ? 'passive' : 'normal'
    player.current.unlock()
    if (!duringPlayback) {
      interruptReply()
      setHeard('')
      setPhase('listening')
    }
    userSpeaking.current = false
    streaming.current?.close()
    const local = await isOfflineConnection()
    if (run !== captureRun.current) return
    const live = !local && realtime && typeof AudioWorkletNode !== 'undefined'
      ? liveSpeech(context.current.language, text => {
        if (run === captureRun.current && capture.current === 'normal') setHeard(text)
      })
      : null
    streaming.current = live
    let localStream: Awaited<ReturnType<typeof offlineCapture>> | undefined
    try {
      if (local) {
        try {
          localStream = await offlineCapture(context.current.language, text => {
            if (run === captureRun.current && capture.current === 'normal') setHeard(text)
          })
        } catch {
          if (run === captureRun.current) {
            capture.current = null
            setPhase('idle')
            setHandsFree(false)
            notice(t.offlineSpeechUnavailable)
          }
          return
        }
        if (run !== captureRun.current) return
        localCapture.current = localStream
      }
      const { blob, end, spoke } = await recorder.current.record({
        onAudio: localStream ? chunk => localStream?.push(chunk) : live ? chunk => live.audio(chunk) : undefined,
        onLevel: (value) => {
          if (capture.current !== 'normal' || Math.abs(value - shownLevel.current) < 0.08) return
          shownLevel.current = value
          setLevel(value)
        },
        onSpeechStart: () => {
          userSpeaking.current = true
          live?.start()
          if (capture.current !== 'passive') return
          capture.current = 'normal'
          interruptReply()
          setHeard('')
          setPhase('listening')
        },
        ...(duringPlayback ? { noSpeechMs: 18000, speechFrames: 3 } : {}),
      })
      if (run !== captureRun.current) return
      const passive = capture.current === 'passive'
      capture.current = null
      if (passive) {
        if (handsFreeRef.current && player.current.busy) listenRef.current(true)
        return
      }
      setLevel(0)
      if (end === 'cancel') return setPhase('idle')
      if (!spoke || blob.size < 1200) {
        if (end === 'silence' && ++silences.current >= 3) {
          silences.current = 0
          setHandsFree(false)
          recorder.current.close()
        } else if (end === 'silence' && handsFreeRef.current) {
          resumeTimer.current = window.setTimeout(() => listenRef.current(), 300)
        }
        return setPhase('idle')
      }
      silences.current = 0
      const finalText = localStream ? await localStream.finish() : live ? await live.finish() : ''
      if (run !== captureRun.current) return
      if (local && !finalText) {
        setPhase('idle')
        notice(t.offlineCommandHelp)
        return
      }
      await send(finalText ? { text: finalText, local } : { audio: blob })
    } catch {
      if (run !== captureRun.current) return
      const passive = capture.current === 'passive'
      capture.current = null
      if (passive) return
      setPhase('idle')
      notice(t.micBlocked)
    } finally {
      localStream?.close()
      if (localCapture.current === localStream) localCapture.current = null
      live?.close()
      if (streaming.current === live) streaming.current = null
    }
  }, [interruptReply, notice, realtime, send, t.micBlocked, t.micMissing, t.offlineCommandHelp, t.offlineSpeechUnavailable])
  listenRef.current = (duringPlayback) => void listen(duringPlayback)

  const tap = useCallback(() => {
    greetingRun.current += 1
    if (phase === 'listening') return recorder.current.stop('speech')
    if (capture.current === 'passive') {
      capture.current = 'normal'
      interruptReply()
      setHeard('')
      setPhase('listening')
      return
    }
    if (phase === 'speaking' || phase === 'thinking') {
      abort.current?.abort()
      player.current.reset()
    }
    if (speak) setHandsFree(true)
    void listen()
  }, [interruptReply, listen, phase, speak])

  const stopAll = useCallback(() => {
    greetingRun.current += 1
    window.clearTimeout(resumeTimer.current)
    captureRun.current += 1
    capture.current = null
    handsFreeRef.current = false
    setHandsFree(false)
    abort.current?.abort()
    player.current.reset()
    streaming.current?.close()
    recorder.current.close()
    setLevel(0)
    setPhase('idle')
  }, [])

  const decide = useCallback(
    async (card: Card, decision: 'confirm' | 'dismiss') => upsertCard(await api.decide(card.id, decision)),
    [upsertCard],
  )

  const playGreeting = useCallback(
    async (url: string, text: string) => {
      if (talked.current) return
      const run = (greetingRun.current += 1)
      setItems((list) => [...list, { id: key(), kind: 'assistant', text }])
      setHeard(text)
      setPhase('speaking')
      try {
        await player.current.playUrl(url)
      } catch {
        if (run !== greetingRun.current) return
        player.current.text(0, text)
        player.current.audio(0, null)
        return player.current.finish()
      }
      if (run !== greetingRun.current) return
      setPhase('idle')
      if (handsFreeRef.current) void listen()
    },
    [listen],
  )

  const speakText = useCallback(
    async (text: string) => {
      player.current.unlock()
      window.clearTimeout(resumeTimer.current)
      const run = ++greetingRun.current
      abort.current?.abort()
      player.current.reset()
      setPhase('speaking')
      if (handsFreeRef.current) listenRef.current(true)
      let url: string | undefined
      try {
        url = await api.speakUrl(text, language)
        if (run === greetingRun.current) await player.current.playUrl(url)
      } catch {
        if (run === greetingRun.current) notice(t.networkProblem)
      } finally {
        if (url) URL.revokeObjectURL(url)
        if (run === greetingRun.current) {
          if (capture.current) {
            capture.current = 'normal'
            setPhase('listening')
          } else {
            setPhase('idle')
            if (handsFreeRef.current) listenRef.current()
          }
        }
      }
    },
    [language, notice, t.networkProblem],
  )

  const announce = useCallback((message: string) => {
    if (phase !== 'idle' && (phase !== 'listening' || userSpeaking.current)) return false
    if (capture.current) {
      captureRun.current += 1
      capture.current = null
      recorder.current.stop('cancel')
      streaming.current?.close()
    }
    setItems(items => [...items, { id: key(), kind: 'assistant', text: message }])
    void speakText(message)
    return true
  }, [phase, speakText])

  const retry = useCallback(() => {
    if (!lastInput.current) return
    setItems((list) => list.filter((item) => !(item.kind === 'notice' && item.retry)))
    void send(lastInput.current)
  }, [send])

  const loadHistory = useCallback(async () => {
    const past = await api.history().catch(() => [])
    const recent: Item[] = past
      .map((m) => ({ id: m.id, kind: m.role === 'user' ? 'user' : 'assistant', text: m.text, past: true }) as Item)
    setItems(list => {
      const current = list.filter(item => !('past' in item && item.past))
      const duplicates = new Set<string>()
      let latest = recent.length
      for (const item of [...current].reverse()) {
        if (item.kind !== 'user' && item.kind !== 'assistant') continue
        for (let index = latest - 1; index >= 0; index -= 1) {
          const saved = recent[index]
          if (saved.kind !== item.kind || saved.text !== item.text) continue
          duplicates.add(saved.id)
          latest = index
          break
        }
      }
      return [...recent.filter(item => !duplicates.has(item.id)), ...current]
    })
  }, [])

  const addExchange = useCallback((said: string, reply: string, cards: Card[], image?: string) => {
    setItems((list) => [
      ...list,
      ...(said ? [{ id: key(), kind: 'user' as const, text: said, image }] : []),
      ...(reply ? [{ id: key(), kind: 'assistant' as const, text: reply }] : []),
      ...cards.map((card) => ({ id: key(), kind: 'card' as const, card })),
    ])
  }, [])

  const reset = useCallback(() => {
    talked.current = false
    stopAll()
    setItems([])
    setHeard('')
  }, [stopAll])

  const clearItems = useCallback(() => setItems([]), [])

  return {
    clearItems,
    phase,
    items,
    level,
    heard,
    latency,
    handsFree,
    setHandsFree,
    tap,
    send,
    stopAll,
    decide,
    playGreeting,
    speakText,
    announce,
    retry,
    loadHistory,
    addExchange,
    setPhase,
    reset,
  }
}
