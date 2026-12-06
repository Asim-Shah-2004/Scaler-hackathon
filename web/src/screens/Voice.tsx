import { Mic, MicOff, Minimize2, PhoneOff, MessageCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ActionCard } from '../components/ActionCard'
import { Orb } from '../components/Orb'
import { api } from '../lib/api'
import { useVoiceSession } from '../lib/voiceSession'
import { useApp } from '../state'

function useTimer() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

export function Voice({ seed }: { seed?: string }) {
  const { route, t, language, profile, config, close, open } = useApp()
  const { convo, active, begin, end: endSession } = useVoiceSession()
  const started = useRef(false)
  const clock = useTimer()

  useEffect(() => {
    if (started.current) return
    started.current = true
    if (active && !seed) return
    begin()
    if (seed) return void convo.send({ text: seed })
    convo.setHandsFree(true)
    if (!profile?.name && config?.voice.tts) {
      api
        .greetingText(language, true)
        .then(({ text }) => convo.playGreeting(api.greetingUrl(language, true), text))
        .catch(() => convo.tap())
      return
    }
    if (!config?.voice.tts) return convo.tap()
    api
      .opener(language)
      .then(async ({ text }) => (text ? convo.playGreeting(await api.speakUrl(text, language), text) : convo.tap()))
      .catch(() => convo.tap())
  }, [convo, seed, profile?.name, config?.voice.tts, language, active, begin])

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
  const typeInstead = () => { convo.stopAll(); open({ kind: 'chat' }) }
  const notices = convo.items.filter((item) => item.kind === 'notice').slice(-1)

  const end = () => {
    endSession()
    close()
  }

  return (
    <div className="voice" role="dialog" aria-modal="true" aria-label={t.voiceEyebrow}>
      <div className="voice-panel">
        <div className="voice-head">
          <span className={`live-dot ${convo.phase === 'listening' ? 'on' : ''}`} />
          <span className="eyebrow grow" style={{ marginLeft: 10 }}>
            {t.voiceEyebrow}
          </span>
          <button className="icon-btn" onClick={() => open(null)} aria-label={t.minimise}>
            <Minimize2 size={21} />
          </button>
        </div>
        <div className="voice-headline" style={{ whiteSpace: 'pre-line' }}>
          {t.voiceHeadline}
        </div>
        <button className="orb-stage" style={{ marginTop: 26 }} onClick={convo.tap} aria-label={status}>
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
          <div className="voice-cards">
            {cards.map((item) => (item.kind === 'card' ? <ActionCard key={item.id} card={item.card} onDecide={convo.decide} compact /> : null))}
          </div>
        )}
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
            aria-label={t.openChat}
          >
            <MessageCircle size={22} />
          </button>
        </div>
        <button type="button" className="btn ghost sm" onClick={typeInstead}>{t.typeInstead}</button>
        <p className="tiny center" style={{ marginTop: 14 }}>
          {t.voiceFoot}
        </p>
      </div>
    </div>
  )
}
