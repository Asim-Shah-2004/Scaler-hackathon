import { useCallback, useEffect, useRef, useState } from 'react'
import { api, streamTurn } from './api'
import type { Strings } from './i18n'
import { errorText } from './labels'
import { SpeechPlayer } from './player'
import { VoiceRecorder } from './recorder'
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
  onProfile: (profile: Partial<Profile>) => void
  onUi?: (action: UiAction) => void
  screen?: string
}

type Input = { audio?: Blob; text?: string }

let counter = 0
const key = () => `i${(counter += 1)}`

export function useConversation({ language, t, speak, onProfile, onUi, screen }: Options) {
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
  const listenRef = useRef<() => void>(() => undefined)
  const greetingRun = useRef(0)
  handsFreeRef.current = handsFree
  player.current.language = language
  const context = useRef({ language, screen, onUi })
  context.current = { language, screen, onUi }

  useEffect(() => {
    if (!speak) return
    const lines = [t.fillerA, t.fillerB]
    Promise.all(lines.map((line) => api.speakUrl(line, language)))
      .then((urls) => player.current.loadFillers(language, urls))
      .catch(() => undefined)
  }, [speak, language, t.fillerA, t.fillerB])

  const notice = useCallback((text: string, retry = false) => {
    setItems((list) => [...list, { id: key(), kind: 'notice', text, retry }])
  }, [])

  useEffect(() => {
    const current = player.current
    const rec = recorder.current
    current.onStart = () => setPhase('speaking')
    current.onIdle = () => {
      setPhase('idle')
      if (handsFreeRef.current) window.setTimeout(() => listenRef.current(), 300)
    }
    return () => {
      current.reset()
      rec.close()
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
      if (event.type === 'error') notice(errorText(t, event.code, event.message))
      if (event.type === 'ui') {
        if (event.action.type === 'set_language') {
          context.current.language = event.action.language
          player.current.language = event.action.language
        }
        if (event.action.type === 'navigate') context.current.screen = event.action.screen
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
      const filler = speak && input.audio ? window.setTimeout(() => player.current.playFiller(), 380) : 0
      try {
        for await (const event of streamTurn(
          { ...input, language: context.current.language, speak, screen: context.current.screen },
          controller.signal,
        )) {
          if (input.text && event.type === 'transcript') continue
          if (event.type === 'audio' || event.type === 'error') window.clearTimeout(filler)
          if (event.type === 'text') spoke = true
          handle(event, assistantId, started)
        }
      } catch (error) {
        window.clearTimeout(filler)
        if ((error as Error).name === 'AbortError') return
        notice(t.networkProblem, true)
      }
      window.clearTimeout(filler)
      if (spoke && speak) player.current.finish()
      else setPhase('idle')
    },
    [handle, notice, speak, t.networkProblem],
  )

  const listen = useCallback(async () => {
    if (!recorder.current.supported) return notice(t.micMissing)
    player.current.unlock()
    player.current.reset()
    abort.current?.abort()
    setHeard('')
    setPhase('listening')
    try {
      const { blob, end, spoke } = await recorder.current.record({ onLevel: setLevel })
      setLevel(0)
      if (end === 'cancel') return setPhase('idle')
      if (!spoke || blob.size < 1200) {
        if (end === 'silence') setHandsFree(false)
        return setPhase('idle')
      }
      await send({ audio: blob })
    } catch {
      setPhase('idle')
      notice(t.micBlocked)
    }
  }, [notice, send, t.micBlocked, t.micMissing])
  listenRef.current = () => void listen()

  const tap = useCallback(() => {
    greetingRun.current += 1
    if (phase === 'listening') return recorder.current.stop('speech')
    if (phase === 'speaking' || phase === 'thinking') {
      abort.current?.abort()
      player.current.reset()
    }
    if (speak) setHandsFree(true)
    void listen()
  }, [listen, phase, speak])

  const stopAll = useCallback(() => {
    greetingRun.current += 1
    setHandsFree(false)
    abort.current?.abort()
    player.current.reset()
    recorder.current.stop('cancel')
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
      player.current.reset()
      setPhase('speaking')
      await player.current.playUrl(await api.speakUrl(text, language)).catch(() => undefined)
      setPhase('idle')
    },
    [language],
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
