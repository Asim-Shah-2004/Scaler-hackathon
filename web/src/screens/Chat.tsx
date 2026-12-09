import { ConversationDocument } from '../components/ConversationDocument'
import { ArrowLeft, ArrowUp, AudioLines, Camera, Copy, History, LayoutGrid, Mic, RefreshCw, Square, SquarePen, Volume2 } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { FeatureHub, featureSteps, primaryFeatureCount, type Feature } from '../components/FeatureHub'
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
  const { t, language, profile, config, setProfile, close, open, toast, getView, setChatTour, overlay } = useApp()
  const session = useVoiceSession()
  const [draft, setDraft] = useState('')
  const logRef = useRef<HTMLDivElement>(null)
  const started = useRef(false)
  const [showHub, setShowHub] = useState(true)
  useEffect(() => {
    const fresh = () => { window.sessionStorage.removeItem('cr.newChat'); session.convo.clearItems(); setTourIndex(null); session.setDocumentDraft(undefined); setShowHub(true) }
    if (window.sessionStorage.getItem('cr.newChat')) fresh()
    window.addEventListener('sakhi-new-chat', fresh)
    return () => window.removeEventListener('sakhi-new-chat', fresh)
  })
  const [moreOpen, setMoreOpen] = useState(false)
  const showCycle = profile?.gender !== "male"
  const steps = useMemo(() => featureSteps(t, showCycle), [t, showCycle])
  const [tourIndex, setTourIndex] = useState<number | null>(null)
  const appliedTour = useRef<number | undefined>(undefined)
  const narrated = useRef<string | null>(null)
  const handledSeed = useRef<string | undefined>(undefined)
  const onProfile = useCallback(
    (patch: Partial<Profile>) => profile && setProfile({ ...profile, ...patch }),
    [profile, setProfile],
  )
  const hasDocument = Boolean(session.documentDraft)
  useEffect(() => {
    if (hasDocument && tourIndex === null) setShowHub(false)
  }, [hasDocument, tourIndex])

  const typed = useConversation({ language, t, speak: false, realtime: config?.voice.realtime, onProfile, onUi: session.onUi, getView, getDocument: session.getDocument })
  useEffect(() => {
    if (!tour) {
      setTourIndex(null)
      setMoreOpen(false)
      return
    }
    if (tourId === appliedTour.current) return
    appliedTour.current = tourId
    setShowHub(tour !== 'end')
    setMoreOpen(false)
    if (tour === 'start') narrated.current = null
    setTourIndex(current => tour === 'start' ? 0 : tour === 'end' ? null
      : tour === 'next' ? (current ?? -1) + 1 < steps.length ? (current ?? -1) + 1 : null : Math.max(0, (current ?? 0) - 1))
  }, [tour, tourId, steps.length])

  const step = tourIndex === null ? undefined : steps[tourIndex]
  useLayoutEffect(() => {
    if (overlay?.kind !== 'chat') return
    setChatTour(step && tourIndex !== null && showHub ? { feature: step.target, step: tourIndex + 1, total: steps.length } : undefined)
  }, [overlay?.kind, setChatTour, showHub, step, steps.length, tourIndex])

  useEffect(() => {
    if (!step) { narrated.current = null; return }
    if (overlay?.kind !== 'chat' || !showHub || !session.active || !config?.voice.tts || narrated.current === step.target) return
    if (session.convo.announce(`${step.title}. ${step.body}`)) narrated.current = step.target
  }, [config?.voice.tts, overlay?.kind, session.active, session.convo.announce, showHub, step])

  const convo = session.active ? session.convo : typed
  const spoken = session.convo.items
  const latestVoiceItem = spoken.at(-1)?.id
  useEffect(() => {
    if (overlay?.kind === 'chat' && !tour && latestVoiceItem) setShowHub(false)
    if (overlay?.kind === 'chat' && tour === 'end' && latestVoiceItem) setShowHub(false)
  }, [latestVoiceItem, overlay?.kind, tour])
  const items = [
    ...typed.items.filter(item => !('past' in item && item.past && spoken.some(live =>
      (live.kind === 'user' || live.kind === 'assistant') && live.kind === item.kind && live.text === item.text)))
      .map(item => ({ item, decide: typed.decide })),
    ...spoken.map(item => ({ item, decide: session.convo.decide })),
  ]

  useEffect(() => {
    if (started.current) return
    started.current = true
    void typed.loadHistory()
  }, [session.active, typed.loadHistory])
  useEffect(() => {
    if (seed && seed !== handledSeed.current) void convo.send({ text: seed })
    handledSeed.current = seed
  }, [convo, seed])

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' })
  }, [convo.items, convo.phase, showHub, spoken.length])

  const photoInput = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const [photoPreview, setPhotoPreview] = useState<string>()
  useEffect(() => () => { if (photoPreview) URL.revokeObjectURL(photoPreview) }, [photoPreview])
  const sharePhoto = async (file: File | undefined) => {
    if (!file || reading) return
    setPhotoPreview(URL.createObjectURL(file))
    const question = draft.trim()
    setDraft('')
    setReading(true)
    setShowHub(false)
    convo.addExchange(question || t.photoShared, '', [])
    try {
      let image = await shrink(file, 1200, 0.72)
      if (image.size > 600_000) image = await shrink(file, 900, 0.62)
      const result = await api.photo(image, language, true, question)
      if (!result.text) throw new Error(t.photoFailed)
      const kind = result.kind === 'bill' || result.kind === 'prescription' ? result.kind : 'report'
      try {
        const saved = await api.saveCareNote({ id: crypto.randomUUID(), kind, text: result.text, measurements: result.measurements })
        await api.attachCareSource(saved.id, image)
        haptic.success()
        toast(t.savedDocuments)
      } catch {
        toast(t.careSourceUnavailable)
      }
      convo.addExchange('', result.text, [])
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
              if (!session.active) typed.stopAll()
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
              if (!session.active) typed.stopAll()
              open({ kind: 'voice' })
            }}
            aria-label={t.talkTo}
          >
            <AudioLines size={21} />
          </button>
          <button className="icon-btn" type="button" onClick={() => { setTourIndex(null); setShowHub(current => !current) }}
            aria-label={t.featureTitle} aria-expanded={showHub}><LayoutGrid size={20} /></button>
          <button className="icon-btn" type="button" aria-label={t.history} onClick={() => {
            setTourIndex(null)
            setShowHub(false)
            void typed.loadHistory()
          }}><History size={20} /></button>
          <button className="icon-btn" onClick={() => { setTourIndex(null); convo.reset(); session.setDocumentDraft(undefined); setShowHub(true) }} aria-label={t.newChat}>
            <SquarePen size={20} />
          </button>
        </div>
        <div className={`chat-log${showHub ? ' chat-discover' : ''}`} ref={logRef} aria-live="polite" aria-relevant="additions">
          {showHub ? <FeatureHub t={t} showCycle={showCycle} more={tourIndex === null ? moreOpen : tourIndex >= primaryFeatureCount}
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
          {session.documentDraft && <ConversationDocument />}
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
          {photoPreview && <button type="button" className="chat-photo-preview private" onClick={() => setPhotoPreview(undefined)} aria-label={t.back}>
            <img src={photoPreview} alt={t.documentPreview} />
          </button>}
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
