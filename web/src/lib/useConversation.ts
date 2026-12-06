import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppView } from '../state'
import { api, liveSpeech, streamTurn } from './api'
import type { Strings } from './i18n'
import { errorText } from './labels'
import { SpeechPlayer } from './player'
import { VoiceRecorder } from './recorder'
import type { RealtimeSpeech } from './realtimeSpeech'
import type { Card, Profile, TurnEvent, UiAction } from './types'

export type Phase = 'idle' | 'listening' | 'thinking' | 'speaking'

export type Item =
  | { id: string; kind: 'user'; text: string; past?: boolean }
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
  onUi?: (action: UiAction) => void
  getView?: () => AppView
}

type Input = { audio?: Blob; text?: string }

let counter = 0
const key = () => `i${(counter += 1)}`

export function useConversation({ language, t, speak, realtime, preloadFillers, onProfile, onUi, getView }: Options) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [items, setItems] = useState<Item[]>([])
  const [level, setLevel] = useState(0)
  const [heard, setHeard] = useState('')
  const [latency, setLatency] = useState<number | null>(null)
  const [handsFree, setHandsFree] = useState(speak)
  const recorder = useRef(new VoiceRecorder())
  const player = useRef(new SpeechPlayer())
  const abort = useRef<AbortController | null>(null)
  const lastInput = useRef<Input | null>(null)
  const handsFreeRef = useRef(handsFree)
  const listenRef = useRef<(duringPlayback?: boolean) => void>(() => undefined)
  const capture = useRef<'normal' | 'passive' | null>(null)
  const captureRun = useRef(0)
  const streaming = useRef<RealtimeSpeech | null>(null)
  const resumeTimer = useRef(0)
  const greetingRun = useRef(0)
  handsFreeRef.current = handsFree
  player.current.language = language
  const context = useRef({ language, getView, onUi })
  context.current = { language, getView, onUi }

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
        context.current.onUi?.(event.action)
      }
    },
    [notice, onProfile, speak, t, upsertCard],
  )

  const send = useCallback(
    async (input: Input) => {
      abort.current?.abort()
      const controller = new AbortController()
      abort.current = controller
      lastInput.current = input
      player.current.reset()
      setPhase('thinking')
      if (input.text) {
        setHeard(input.text)
        setItems((list) => [...list, { id: key(), kind: 'user', text: input.text! }])
      }
      const assistantId = key()
      const started = performance.now()
      let spoke = false
      let ended = false
      const getCurrentView = context.current.getView
      const view = getCurrentView?.()
      let viewRevision = view?.revision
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
            language: context.current.language,
            speak,
            screen: view?.overlay?.kind ?? view?.route,
            underlyingScreen: view?.route,
            bodyRegion: view?.route === 'workspace' ? view.bodyRegion : undefined,
            workspacePanel: view?.route === 'workspace' ? view.workspacePanel : undefined,
            anatomyTopic: view?.route === 'workspace' && view.workspacePanel === 'research' ? view.anatomyTopic : undefined,
            anatomyModel: view?.route === 'workspace' && view.workspacePanel === 'research' ? view.anatomyModel : undefined,
            cyclePanel: view?.route === 'cycle' ? view.cyclePanel : undefined,
            cycleDay: view?.route === 'cycle' ? view.cycleDay : undefined,
            touring: view?.overlay?.kind === 'chat' && Boolean(view.overlay.tour && view.overlay.tour !== 'end'),
            cycleEditing: view?.route === 'cycle' ? view.cycleEditing : undefined,
          },
          controller.signal,
        )) {
          if (controller.signal.aborted) break
          if (input.text && event.type === 'transcript') continue
          if (event.type === 'audio' || event.type === 'error') window.clearTimeout(filler)
          if (event.type === 'text') spoke = true
          if (event.type === 'done' || event.type === 'error') ended = true
          if (event.type === 'ui' && ['navigate', 'open_period_log', 'open_cycle_view', 'start_tour', 'show_body_map', 'edit_body_map', 'open_document_review', 'open_research', 'open_care_summary', 'find_providers', 'open_provider_details'].includes(event.action.type)) {
            if (getCurrentView?.().revision !== viewRevision) continue
            handle(event, assistantId, started)
            viewRevision = getCurrentView?.().revision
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
      if (spoke && speak) player.current.finish()
      else {
        player.current.reset()
        setPhase('idle')
      }
    },
    [handle, notice, speak, t.networkProblem],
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
    streaming.current?.close()
    const live = realtime && typeof AudioWorkletNode !== 'undefined'
      ? liveSpeech(context.current.language, text => {
        if (run === captureRun.current && capture.current === 'normal') setHeard(text)
      })
      : null
    streaming.current = live
    try {
      const { blob, end, spoke } = await recorder.current.record({
        onAudio: live ? chunk => live.audio(chunk) : undefined,
        onLevel: (value) => {
          if (capture.current === 'normal') setLevel(value)
        },
        onSpeechStart: () => {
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
        if (end === 'silence') {
          setHandsFree(false)
          recorder.current.close()
        }
        return setPhase('idle')
      }
      const finalText = live ? await live.finish() : ''
      if (run === captureRun.current) await send(finalText ? { text: finalText } : { audio: blob })
    } catch {
      if (run !== captureRun.current) return
      const passive = capture.current === 'passive'
      capture.current = null
      if (passive) return
      setPhase('idle')
      notice(t.micBlocked)
    } finally {
      live?.close()
      if (streaming.current === live) streaming.current = null
    }
  }, [interruptReply, notice, realtime, send, t.micBlocked, t.micMissing])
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
      window.clearTimeout(resumeTimer.current)
      const run = ++greetingRun.current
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

  const retry = useCallback(() => {
    if (!lastInput.current) return
    setItems((list) => list.filter((item) => !(item.kind === 'notice' && item.retry)))
    void send(lastInput.current)
  }, [send])

  const loadHistory = useCallback(async () => {
    const past = await api.history().catch(() => [])
    const recent: Item[] = past
      .slice(-8)
      .map((m) => ({ id: key(), kind: m.role === 'user' ? 'user' : 'assistant', text: m.text, past: true }) as Item)
    setItems((list) => [...recent, ...list])
  }, [])

  const addExchange = useCallback((said: string, reply: string, cards: Card[]) => {
    setItems((list) => [
      ...list,
      ...(said ? [{ id: key(), kind: 'user' as const, text: said }] : []),
      ...(reply ? [{ id: key(), kind: 'assistant' as const, text: reply }] : []),
      ...cards.map((card) => ({ id: key(), kind: 'card' as const, card })),
    ])
  }, [])

  const reset = useCallback(() => {
    stopAll()
    setItems([])
    setHeard('')
  }, [stopAll])

  return {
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
    retry,
    loadHistory,
    addExchange,
    setPhase,
    reset,
  }
}
