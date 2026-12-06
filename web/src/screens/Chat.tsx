import { ArrowLeft, ArrowUp, AudioLines, Camera, Copy, LayoutGrid, Mic, RefreshCw, Square, SquarePen, Volume2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FeatureHub, featureCount, featureSteps, primaryFeatureCount, type Feature } from '../components/FeatureHub'
import { Tour } from '../components/Tour'
import { ActionCard } from '../components/ActionCard'
import { MiniVoice } from '../components/MiniVoice'
import { Mark } from '../components/Brand'
import { OrbBadge } from '../components/Orb'
import { api } from '../lib/api'
import { haptic } from '../lib/haptics'
import { suggestions } from '../lib/i18n'
import { shrink } from '../lib/image'
import type { Profile } from '../lib/types'
import { useConversation } from '../lib/useConversation'
import { useVoiceSession } from '../lib/voiceSession'
import { useApp, type Overlay } from '../state'

export function Chat({ seed, tour, tourId, onFeature }: {
  seed?: string
  tour?: NonNullable<Overlay>['tour']
  tourId?: number
  onFeature: (feature: Feature) => void
}) {
  const { t, language, profile, config, setProfile, close, open, toast, getView } = useApp()
  const session = useVoiceSession()
  const [draft, setDraft] = useState('')
  const logRef = useRef<HTMLDivElement>(null)
  const started = useRef(false)
  const [showHub, setShowHub] = useState(true)
  const [moreOpen, setMoreOpen] = useState(false)
  const steps = useMemo(() => featureSteps(t), [t])
  const [tourIndex, setTourIndex] = useState<number | null>(null)
  const appliedTour = useRef<number | undefined>(undefined)
  const narrated = useRef<number | null>(null)
  const handledSeed = useRef<string | undefined>(undefined)
  const onProfile = useCallback(
    (patch: Partial<Profile>) => profile && setProfile({ ...profile, ...patch }),
    [profile, setProfile],
  )
  const convo = useConversation({ language, t, speak: false, realtime: config?.voice.realtime, onProfile, onUi: session.onUi, getView })
  useEffect(() => {
    if (!tour) {
      setTourIndex(null)
      setMoreOpen(false)
      return
    }
    if (tourId === appliedTour.current) return
    appliedTour.current = tourId
    setShowHub(true)
    setMoreOpen(false)
    setTourIndex(current => tour === 'start' ? 0 : tour === 'end' ? null
      : tour === 'next' ? Math.min(featureCount - 1, (current ?? -1) + 1) : Math.max(0, (current ?? 0) - 1))
  }, [tour, tourId])

  useEffect(() => {
    if (tourIndex === null) { narrated.current = null; return }
    if (!session.active || !config?.voice.tts || session.convo.phase !== 'idle' || narrated.current === tourIndex) return
    narrated.current = tourIndex
    const step = steps[tourIndex]
    void session.convo.speakText(`${step.title}. ${step.body}`)
  }, [config?.voice.tts, session.active, session.convo.phase, session.convo.speakText, steps, tourIndex])

  const voiceFrom = useRef(session.convo.items.length)
  const wasActive = useRef(session.active)
  if (session.active && !wasActive.current) voiceFrom.current = session.convo.items.length
  wasActive.current = session.active
  const spoken = session.convo.items.slice(voiceFrom.current).filter((item) => !(item.kind === 'notice'))
  const items = [
    ...convo.items.map((item) => ({ item, decide: convo.decide })),
    ...spoken.map((item) => ({ item, decide: session.convo.decide })),
  ]

  useEffect(() => {
    if (started.current) return
    started.current = true
    void convo.loadHistory()
  }, [convo])
  useEffect(() => {
    if (seed && seed !== handledSeed.current) void convo.send({ text: seed })
    handledSeed.current = seed
  }, [convo, seed])

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' })
  }, [convo.items, convo.phase, spoken.length])

  const photoInput = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const sharePhoto = async (file: File | undefined) => {
    if (!file) return
    setReading(true)
    convo.addExchange(t.photoShared, '', [])
    try {
      const result = await api.photo(await shrink(file), language)
      haptic.success()
      convo.addExchange('', result.text || t.photoFailed, result.cards)
    } catch {
      convo.addExchange('', t.photoFailed, [])
    } finally {
      setReading(false)
      if (photoInput.current) photoInput.current.value = ''
    }
  }

  const submit = (text = draft) => {
    if (!text.trim()) return
    void convo.send({ text: text.trim() })
    setDraft('')
    if (tourIndex === null) setShowHub(false)
  }

  const fresh = convo.items.every((item) => (item.kind === 'user' || item.kind === 'assistant') && item.past)
  const listening = convo.phase === 'listening'

  return (
    <div className="chat" role="dialog" aria-modal="true" aria-label={t.chatTitle}>
      <div className="chat-panel">
        <div className="chat-head">
          <button
            className="icon-btn"
            onClick={() => {
              convo.stopAll()
              close()
            }}
            aria-label={t.back}
          >
            <ArrowLeft size={22} />
          </button>
          <OrbBadge size={34} />
          <div className="subtitle grow">{t.chatTitle}</div>
          <button
            className="icon-btn"
            onClick={() => {
              convo.stopAll()
              open({ kind: 'voice' })
            }}
            aria-label={t.talkTo}
          >
            <AudioLines size={21} />
          </button>
          <button className="icon-btn" type="button" onClick={() => setShowHub(current => !current)}
            aria-label={t.featureTitle} aria-expanded={showHub}><LayoutGrid size={20} /></button>
          <button className="icon-btn" onClick={() => { convo.reset(); setShowHub(true) }} aria-label={t.newChat}>
            <SquarePen size={20} />
          </button>
        </div>
        <div className={`chat-log${showHub ? ' chat-discover' : ''}`} ref={logRef} aria-live="polite" aria-relevant="additions">
          {showHub ? <FeatureHub t={t} more={tourIndex === null ? moreOpen : tourIndex >= primaryFeatureCount}
            onMore={setMoreOpen} onOpen={feature => {
              setMoreOpen(false)
              onFeature(feature)
            }} onTour={() => open({ kind: 'chat', tour: 'start', tourId: performance.now() })} /> : <>
          {items.map(({ item, decide }) => {
            if (item.kind === 'card') return <ActionCard key={item.id} card={item.card} onDecide={decide} compact />
            if (item.kind === 'user')
              return (
                <div key={item.id} className={`msg-user ${item.past ? 'past' : ''}`}>
                  {item.text}
                </div>
              )
            if (item.kind === 'notice')
              return (
                <div key={item.id} className="notice">
                  {item.text}
                  {item.retry && (
                    <button className="btn sm" onClick={convo.retry}>
                      {t.retry}
                    </button>
                  )}
                </div>
              )
            return (
              <div key={item.id} className={`msg-ai ${item.past ? 'past' : ''}`}>
                <div className="who">
                  <Mark size={16} /> {t.chatTitle}
                </div>
                <div>{item.text}</div>
                {!item.past && (
                  <div className="msg-tools">
                    <button
                      aria-label={t.copy}
                      onClick={() => navigator.clipboard?.writeText(item.text).then(() => toast(t.copied))}
                    >
                      <Copy size={16} />
                    </button>
                    {config?.voice.tts && (
                      <button aria-label={t.listen} onClick={() => convo.speakText(item.text)}>
                        <Volume2 size={17} />
                      </button>
                    )}
                    <button style={{ color: 'var(--forest)' }} onClick={() => submit(t.explainAgain)}>
                      <RefreshCw size={15} /> {t.explainDifferently}
                    </button>
                  </div>
                )}
              </div>
            )
          })}
          {(convo.phase === 'thinking' || reading) && (
            <div className="msg-ai">
              <div className="who">
                <Mark size={16} /> {t.chatTitle}
              </div>
              <span className="typing">
                <i />
                <i />
                <i />
              </span>
            </div>
          )}
          {fresh && convo.phase === 'idle' && (
            <div className="stack" style={{ marginTop: 'auto', gap: 8 }}>
              <div className="eyebrow">{t.tryAsking}</div>
              {suggestions(t).map((text) => (
                <button key={text} className="chip" style={{ whiteSpace: 'normal', textAlign: 'left' }} onClick={() => submit(text)}>
                  {text}
                </button>
              ))}
            </div>
          )}
          </>}
        </div>
        <MiniVoice docked />
        <div className="composer">
          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => void sharePhoto(event.target.files?.[0])}
          />
          <button
            className="attach"
            onClick={() => photoInput.current?.click()}
            disabled={reading}
            aria-label={t.photoButton}
            title={t.photoButton}
          >
            <Camera size={20} />
          </button>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && submit()}
            placeholder={listening ? t.statusListening : t.askAnything}
            aria-label={t.askAnything}
          />
          {draft.trim() ? (
            <button className="send" onClick={() => submit()} aria-label={t.send}>
              <ArrowUp size={21} />
            </button>
          ) : (
            <button className={`send ${listening ? 'listening' : ''}`} onClick={convo.tap} aria-label={t.statusListening} aria-pressed={listening}>
              {listening ? <Square size={16} fill="#fff" /> : <Mic size={20} />}
            </button>
          )}
        </div>
      </div>
      {showHub && tourIndex !== null && <Tour steps={steps} activeIndex={tourIndex} onIndexChange={setTourIndex}
        onDone={() => {
          setTourIndex(null)
          setMoreOpen(false)
          open({ kind: 'chat', tour: 'end', tourId: performance.now() })
        }} />}
    </div>
  )
}
