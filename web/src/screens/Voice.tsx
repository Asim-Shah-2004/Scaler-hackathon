import { Check, Mic, MicOff, PhoneOff, X, Zap } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActionCard } from '../components/ActionCard'
import { Orb } from '../components/Orb'
import { api } from '../lib/api'
import type { Profile } from '../lib/types'
import { useConversation } from '../lib/useConversation'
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
  const { t, language, profile, config, setProfile, close, open } = useApp()
  const started = useRef(false)
  const clock = useTimer()
  const onProfile = useCallback(
    (patch: Partial<Profile>) => profile && setProfile({ ...profile, ...patch }),
    [profile, setProfile],
  )
  const convo = useConversation({ language, t, speak: true, onProfile })

  useEffect(() => {
    if (started.current) return
    started.current = true
    if (seed) return void convo.send({ text: seed })
    if (!profile?.name && config?.voice.tts) {
      api
        .greetingText(language, true)
        .then(({ text }) => convo.playGreeting(api.greetingUrl(language, true), text))
        .catch(() => convo.tap())
      return
    }
    convo.tap()
  }, [convo, seed, profile?.name, config?.voice.tts, language])

  const status = {
    idle: t.statusIdle,
    listening: t.statusListening,
    thinking: t.statusThinking,
    speaking: t.statusSpeaking,
  }[convo.phase]
  const lastAssistant = [...convo.items].reverse().find((item) => item.kind === 'assistant')
  const quote = convo.phase === 'listening' ? convo.heard : lastAssistant?.kind === 'assistant' ? lastAssistant.text : convo.heard
  const cards = convo.items.filter((item) => item.kind === 'card').slice(-2)
  const notices = convo.items.filter((item) => item.kind === 'notice').slice(-1)

  const end = () => {
    convo.stopAll()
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
          {convo.latency !== null && (
            <span className="speed" title="Time to first spoken word">
              <Zap size={12} /> {(convo.latency / 1000).toFixed(1)}s
            </span>
          )}
          <button className="icon-btn" onClick={end} aria-label={t.endConversation}>
            <X size={24} />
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
        <div className={`voice-quote ${quote ? '' : 'dim'}`} aria-live="polite">
          {quote ? `“${quote}”` : t.voiceExample}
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
            onClick={() => {
              convo.stopAll()
              open({ kind: 'chat' })
            }}
            aria-label={t.openChat}
          >
            <Check size={22} />
          </button>
        </div>
        <p className="tiny center" style={{ marginTop: 14 }}>
          {t.voiceFoot}
        </p>
      </div>
    </div>
  )
}
