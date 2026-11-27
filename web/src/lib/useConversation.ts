import { useCallback, useEffect, useRef, useState } from 'react'
import { api, streamTurn } from './api'
import { SpeechPlayer } from './player'
import { VoiceRecorder } from './recorder'
import type { Card, Profile, TurnEvent } from './types'

export type Phase = 'idle' | 'listening' | 'thinking' | 'speaking'

export type Item =
  | { id: string; kind: 'user'; text: string }
  | { id: string; kind: 'assistant'; text: string }
  | { id: string; kind: 'card'; card: Card }
  | { id: string; kind: 'notice'; text: string; retry?: boolean }
  | { id: string; kind: 'past'; text: string; role: 'user' | 'assistant' }

interface Options {
  language: string
  onProfile: (profile: Partial<Profile>) => void
}

let counter = 0
const key = () => `i${(counter += 1)}`

export function useConversation({ language, onProfile }: Options) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [items, setItems] = useState<Item[]>([])
  const [level, setLevel] = useState(0)
  const [latency, setLatency] = useState<number | null>(null)
  const [handsFree, setHandsFree] = useState(true)
  const recorder = useRef(new VoiceRecorder())
  const player = useRef(new SpeechPlayer())
  const abort = useRef<AbortController | null>(null)
  const lastInput = useRef<{ audio?: Blob; text?: string } | null>(null)
  const handsFreeRef = useRef(handsFree)
  const listenRef = useRef<() => void>(() => undefined)
  handsFreeRef.current = handsFree
  player.current.language = language

  useEffect(() => {
    const current = player.current
    current.onStart = () => setPhase('speaking')
    current.onIdle = () => {
      setPhase('idle')
      if (handsFreeRef.current) window.setTimeout(() => listenRef.current(), 250)
    }
    return () => {
      current.reset()
      recorder.current.close()
      abort.current?.abort()
    }
  }, [])

  const upsertCard = useCallback((card: Card) => {
    setItems((list) => {
      const index = list.findIndex((item) => item.kind === 'card' && item.card.id === card.id)
      if (index < 0) return [...list, { id: key(), kind: 'card', card }]
      const next = [...list]
      next[index] = { ...next[index], card } as Item
      return next
    })
  }, [])

  const handle = useCallback(
    (event: TurnEvent, assistantId: string, started: number) => {
      if (event.type === 'transcript') setItems((list) => [...list, { id: key(), kind: 'user', text: event.text }])
      if (event.type === 'text') {
        player.current.text(event.index, event.text)
        setItems((list) => {
          const existing = list.find((item) => item.id === assistantId)
          if (!existing) return [...list, { id: assistantId, kind: 'assistant', text: event.text }]
          return list.map((item) =>
            item.id === assistantId && item.kind === 'assistant' ? { ...item, text: `${item.text} ${event.text}` } : item,
          )
        })
      }
      if (event.type === 'audio') {
        if (event.index === 0) setLatency(Math.round(performance.now() - started))
        player.current.audio(event.index, event.data)
      }
      if (event.type === 'card') upsertCard(event.card)
      if (event.type === 'profile') onProfile(event.profile)
      if (event.type === 'error') setItems((list) => [...list, { id: key(), kind: 'notice', text: event.message }])
    },
    [onProfile, upsertCard],
  )

  const send = useCallback(
    async (input: { audio?: Blob; text?: string }) => {
      abort.current?.abort()
      const controller = new AbortController()
      abort.current = controller
      lastInput.current = input
      player.current.reset()
      setPhase('thinking')
      if (input.text) setItems((list) => [...list, { id: key(), kind: 'user', text: input.text! }])
      const assistantId = key()
      const started = performance.now()
      let spoke = false
      try {
        for await (const event of streamTurn({ ...input, language }, controller.signal)) {
          if (input.text && event.type === 'transcript') continue
          if (event.type === 'text') spoke = true
          handle(event, assistantId, started)
        }
      } catch (error) {
        if ((error as Error).name === 'AbortError') return
        setItems((list) => [...list, { id: key(), kind: 'notice', text: 'Network problem. Your message is kept.', retry: true }])
      }
      if (spoke) player.current.finish()
      else setPhase('idle')
    },
    [handle, language],
  )

  const listen = useCallback(async () => {
    if (!recorder.current.supported) {
      setItems((list) => [...list, { id: key(), kind: 'notice', text: 'Microphone not available. Please type.' }])
      return
    }
    player.current.unlock()
    player.current.reset()
    abort.current?.abort()
    setPhase('listening')
    try {
      const { blob, end, spoke } = await recorder.current.record({ onLevel: setLevel })
      setLevel(0)
      if (end === 'cancel') return setPhase('idle')
      if (!spoke || blob.size < 1200) {
        setHandsFree(end === 'silence' ? false : handsFreeRef.current)
        return setPhase('idle')
      }
      await send({ audio: blob })
    } catch {
      setPhase('idle')
      setItems((list) => [...list, { id: key(), kind: 'notice', text: 'Please allow microphone access.' }])
    }
  }, [send])
  listenRef.current = () => void listen()

  const tap = useCallback(() => {
    if (phase === 'listening') return recorder.current.stop('speech')
    if (phase === 'speaking' || phase === 'thinking') {
      abort.current?.abort()
      player.current.reset()
    }
    setHandsFree(true)
    void listen()
  }, [listen, phase])

  const stopAll = useCallback(() => {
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
      setItems((list) => [...list, { id: key(), kind: 'assistant', text }])
      setPhase('speaking')
      try {
        await player.current.playUrl(url)
      } catch {
        player.current.text(0, text)
        player.current.audio(0, null)
        return player.current.finish()
      }
      setPhase('idle')
      if (handsFreeRef.current) void listen()
    },
    [listen],
  )

  const retry = useCallback(() => {
    if (!lastInput.current) return
    setItems((list) => list.filter((item) => !(item.kind === 'notice' && item.retry)))
    void send({ ...lastInput.current, text: lastInput.current.audio ? undefined : lastInput.current.text })
  }, [send])

  const loadHistory = useCallback(async () => {
    const past = await api.history().catch(() => [])
    const recent = past.slice(-6).map((m) => ({ id: key(), kind: 'past' as const, text: m.text, role: m.role }))
    setItems((list) => [...recent, ...list])
  }, [])

  return { phase, items, level, latency, handsFree, setHandsFree, tap, send, stopAll, decide, playGreeting, retry, loadHistory }
}
