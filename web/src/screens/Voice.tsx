import { Mic, MicOff, Minimize2, PhoneOff, MessageCircle, Send } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ActionCard } from '../components/ActionCard'
import { DocumentReview } from '../components/CareNotes'
import { ConversationDocument } from '../components/ConversationDocument'
import { InsightPanel } from '../components/InsightPanel'
import { GlancePanel } from '../components/GlancePanel'
import { VisualPanel } from '../components/VisualPanel'
import { MatchPanel } from '../components/MatchPanel'
import { CarePathPanel } from '../components/CarePathPanel'
import { Orb } from '../components/Orb'
import { PlanPanel } from '../components/PlanPanel'
import { VapiCall } from '../components/VapiCall'
import { api } from '../lib/api'
import { useVoiceSession } from '../lib/voiceSession'
import { useApp } from '../state'
import { DayAheadButton } from './Home'

function useTimer() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

export function Voice({ seed, welcome = false }: { seed?: string; welcome?: boolean }) {
  const { route, t, language, profile, config, close, open, refresh } = useApp()
  const { convo, active, begin, end: endSession, uploadKind, closeUpload, documentDraft, insight, glance, closeGlance, visual, closeVisual, match, closeMatch, carePath, closeCarePath, plan, setPlan, closeInsight, onUi } = useVoiceSession()
  const started = useRef(false)
  const clock = useTimer()
  const [typing, setTyping] = useState(false)
  const [draft, setDraft] = useState('')

  useEffect(() => {
    if (started.current) return
    started.current = true
    if (active && !seed && !welcome) return
    begin()
    if (seed) return void convo.send({ text: seed })
    convo.setHandsFree(true)
    if (welcome) {
      const closed = () => Boolean(window.sessionStorage.getItem('cr.voiceClosed'))
      const words = profile?.onboarded ? t.voiceWelcomeReady : t.voiceWelcomeSetup
      if (!config?.voice.tts) {
        convo.addExchange('', words, [])
        return convo.tap()
      }
      void api.speakUrl(words, language).then(async url => {
        try { if (!closed()) await convo.playGreeting(url, words) }
        finally { URL.revokeObjectURL(url) }
      }).catch(() => {
        if (closed()) return
        convo.addExchange('', words, [])
        convo.tap()
      })
      return
    }
    if (!profile?.name && config?.voice.tts) {
      api
        .greetingText(language, true)
        .then(({ text }) => convo.playGreeting(api.greetingUrl(language, true), text))
        .catch(() => convo.tap())
      return
    }
    if (!config?.voice.tts || window.sessionStorage.getItem('cr.greeted')) return convo.tap()
    window.sessionStorage.setItem('cr.greeted', '1')
    api
      .opener(language)
      .then(async ({ text }) => (text ? convo.playGreeting(await api.speakUrl(text, language), text) : convo.tap()))
      .catch(() => convo.tap())
  }, [convo, seed, profile?.name, config?.voice.tts, language, active, begin, welcome, profile?.onboarded, t.voiceWelcomeReady, t.voiceWelcomeSetup])

  const status = {
    idle: t.statusIdle,
    listening: t.statusListening,
    thinking: t.statusThinking,
    speaking: t.statusSpeaking,
  }[convo.phase]
  const lastAssistant = [...convo.items].reverse().find((item) => item.kind === 'assistant')
  const lastUser = [...convo.items].reverse().find((item) => item.kind === 'user')
  const said = convo.phase === 'listening' && convo.heard ? convo.heard : lastUser?.kind === 'user' ? lastUser.text : ''
  const quote = lastAssistant?.kind === 'assistant' ? lastAssistant.text : ''
  const cards = convo.items.filter((item) => item.kind === 'card').slice(-2)
  const example = route === 'cycle' ? t.suggest4 : route === 'visits' ? t.suggest2 : route === 'reminders' ? t.suggest3
    : route === 'care' ? t.suggest6 : t.voiceExample
  const typeInstead = () => {
    if (welcome) setTyping(value => !value)
    else open({ kind: 'chat' })
  }
  const notices = convo.items.filter((item) => item.kind === 'notice').slice(-1)

  const inlineTool = useRef<HTMLDivElement>(null)
  const hasDocument = Boolean(documentDraft)
  useEffect(() => {
    if (uploadKind || documentDraft || insight || glance || visual || match || carePath || plan) inlineTool.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [uploadKind, hasDocument, insight?.topic, glance, visual, match?.id, carePath, plan?.id])

  const cardList = useRef<HTMLDivElement>(null)
  const lastCard = cards.at(-1)?.id
  useEffect(() => {
    if (lastCard) cardList.current?.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [lastCard])

  const end = () => {
    endSession()
    close()
  }

  return (
    <div className={`voice ${welcome ? 'voice-arriving' : ''}`} role="dialog" aria-modal="true" aria-label={t.voiceEyebrow}>
      <div className="voice-panel">
        <div className="voice-head">
          <span className={`live-dot ${convo.phase === 'listening' ? 'on' : ''}`} />
          <span className="eyebrow grow" style={{ marginLeft: 10 }}>
            {t.voiceEyebrow}
          </span>
          <DayAheadButton />
          {!welcome && <VapiCall />}
          <button className="icon-btn" disabled={welcome} onClick={() => open(null)} aria-label={t.minimise}>
            <Minimize2 size={21} />
          </button>
        </div>
        <div className="voice-scroll">
        <div className="voice-headline" style={{ whiteSpace: 'pre-line' }}>
          {t.voiceHeadline}
        </div>
        <button className="orb-stage voice-orb" onClick={convo.tap} aria-label={status}>
          <Orb size={cards.length ? 170 : 220} level={convo.level} speaking={convo.phase === 'speaking'} />
        </button>
        <div className="voice-timer">{clock}</div>
        <div className="voice-status" aria-live="polite">
          {status}
        </div>
        {said && (
          <div className="voice-said">
            <span className="who">{t.youSaid}</span>
            {said}
          </div>
        )}
        <div className={`voice-quote ${quote ? '' : 'dim'}`} style={said ? { marginTop: 10 } : undefined} aria-live="polite">
          {quote ? `“${quote}”` : example}
        </div>
        {notices.map((item) =>
          item.kind === 'notice' ? (
            <div key={item.id} className="notice" style={{ marginTop: 10 }}>
              {item.text}
              {item.retry && (
                <button className="btn sm" onClick={convo.retry}>
                  {t.retry}
                </button>
              )}
            </div>
          ) : null,
        )}
        {cards.length > 0 && (
          <div className="voice-cards" ref={cardList}>
            {cards.map((item) => (item.kind === 'card' ? <ActionCard key={item.id} card={item.card} onDecide={convo.decide} compact /> : null))}
          </div>
        )}
        {(uploadKind || documentDraft || insight || glance || visual || match || carePath || plan) && <div className="voice-inline-tool" ref={inlineTool}>
          {plan && <PlanPanel plan={plan} onPlan={setPlan} onMeals={() => void onUi({ type: 'navigate', screen: 'nutrition' })} />}
          {visual && <VisualPanel visual={visual} onClose={closeVisual} onStep={(text) => void convo.send({ text })} />}
          {carePath && <CarePathPanel path={carePath} onClose={closeCarePath} onStep={(text) => void convo.send({ text })} />}
          {match && <MatchPanel match={match} onClose={closeMatch} />}
          {glance && <GlancePanel glance={glance} onClose={closeGlance} onStep={(text) => void convo.send({ text })} onOpen={(screen) => void onUi({ type: 'navigate', screen } as Parameters<typeof onUi>[0])} />}
          {insight && <InsightPanel insight={insight} onClose={closeInsight} onStep={(text) => void convo.send({ text })} />}
          {uploadKind && <section>
            <button className="btn ghost sm" onClick={closeUpload}>{t.cancelVisit}</button>
            <DocumentReview key={uploadKind} initialKind={uploadKind} onSaved={() => { void refresh().catch(() => undefined) }} />
          </section>}
          {documentDraft && <ConversationDocument />}
        </div>}
        </div>
        <div className="voice-controls">
          <button
            className={`round ${convo.phase === 'listening' ? 'sage' : ''}`}
            onClick={convo.tap}
            aria-label={status}
            aria-pressed={convo.phase === 'listening'}
          >
            {convo.phase === 'listening' ? <Mic size={22} /> : convo.handsFree ? <Mic size={22} /> : <MicOff size={22} />}
          </button>
          <button className="round big clay" onClick={end} aria-label={t.endConversation}>
            <PhoneOff size={26} />
          </button>
          <button
            className="round"
            onClick={typeInstead}
            aria-label={welcome ? t.typeInstead : t.openChat}
            aria-expanded={welcome ? typing : undefined}
          >
            <MessageCircle size={22} />
          </button>
        </div>
        {typing ? <form className="voice-setup-form" onSubmit={event => {
          event.preventDefault()
          if (!draft.trim()) return
          void convo.send({ text: draft.trim() })
          setDraft('')
        }}>
          <input aria-label={t.typeInstead} placeholder={t.typeInstead} value={draft}
            onChange={event => setDraft(event.target.value)} autoFocus />
          <button className="icon-btn" type="submit" aria-label={t.send} disabled={!draft.trim() || convo.phase === 'thinking'}>
            <Send size={19} />
          </button>
        </form> : <button type="button" className="btn ghost sm" onClick={typeInstead}>{t.typeInstead}</button>}
        <p className="tiny center" style={{ marginTop: 14 }}>
          {t.voiceFoot}
        </p>
      </div>
    </div>
  )
}
