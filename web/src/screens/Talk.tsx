import { Ear, EarOff, Keyboard, SendHorizontal, X, Zap } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActionCard } from '../components/ActionCard'
import { MicOrb } from '../components/MicOrb'
import { api } from '../lib/api'
import { suggestions } from '../lib/i18n'
import type { Profile } from '../lib/types'
import { useConversation, type Phase } from '../lib/useConversation'
import { useApp } from '../state'

function statusText(phase: Phase, t: ReturnType<typeof useApp>['t']): string {
  return { idle: t.tapToSpeak, listening: t.listening, thinking: t.thinking, speaking: t.speaking }[phase]
}

export function Talk() {
  const { t, language, profile, config, setProfile, talkSeed, closeTalk } = useApp()
  const [typing, setTyping] = useState(false)
  const [draft, setDraft] = useState('')
  const logRef = useRef<HTMLDivElement>(null)
  const started = useRef(false)
  const onProfile = useCallback(
    (patch: Partial<Profile>) => profile && setProfile({ ...profile, ...patch }),
    [profile, setProfile],
  )
  const convo = useConversation({ language, onProfile })
  const languageName = config?.languages.find((lang) => lang.code === language)?.native ?? language

  useEffect(() => {
    if (started.current) return
    started.current = true
    void convo.loadHistory()
    if (talkSeed) {
      void convo.send({ text: talkSeed })
      return
    }
    if (!profile?.name && config?.voice.tts) {
      api
        .greetingText(language, true)
        .then(({ text }) => convo.playGreeting(api.greetingUrl(language, true), text))
        .catch(() => convo.tap())
      return
    }
    convo.tap()
  }, [convo, talkSeed, profile?.name, config?.voice.tts, language])

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' })
  }, [convo.items])

  const submit = () => {
    if (!draft.trim()) return
    void convo.send({ text: draft.trim() })
    setDraft('')
  }

  const close = () => {
    convo.stopAll()
    closeTalk()
  }

  const keysMissing = config && !config.voice.assistant
  return (
    <div className="talk" role="dialog" aria-modal="true" aria-label="Talk to Sakhi">
      <div className="talk-panel">
        <div className="talk-head">
          <button className="round-btn" onClick={close} aria-label="Close">
            <X size={20} />
          </button>
          <div className="grow">
            <div className="h3">Sakhi</div>
            <div className="tiny muted">{languageName}</div>
          </div>
          {convo.latency !== null && (
            <span className="latency" title="Time from end of speech to first audio">
              <Zap size={12} /> {(convo.latency / 1000).toFixed(1)}s
            </span>
          )}
          <button
            className={`round-btn ${convo.handsFree ? 'ink' : ''}`}
            onClick={() => convo.setHandsFree(!convo.handsFree)}
            aria-label="Hands-free conversation"
          >
            {convo.handsFree ? <Ear size={19} /> : <EarOff size={19} />}
          </button>
        </div>
        <div className="talk-log" ref={logRef} aria-live="polite" aria-relevant="additions">
          {keysMissing && <div className="bubble notice">AI {t.keyNotSet} (GROQ_API_KEYS)</div>}
          {convo.items.every((item) => item.kind === 'past') && (
            <div className="col" style={{ marginTop: 18 }}>
              <div className="h2">{t.heroTitle}</div>
              <div className="muted small">{t.suggestions}</div>
              <div className="col" style={{ gap: 8 }}>
                {suggestions(language).map((text) => (
                  <button key={text} className="chip" style={{ justifyContent: 'flex-start' }} onClick={() => convo.send({ text })}>
                    “{text}”
                  </button>
                ))}
              </div>
            </div>
          )}
          {convo.items.map((item) => {
            if (item.kind === 'card') return <ActionCard key={item.id} card={item.card} onDecide={convo.decide} />
            if (item.kind === 'past')
              return (
                <div key={item.id} className={`bubble ${item.role}`} style={{ opacity: 0.5 }}>
                  {item.text}
                </div>
              )
            return (
              <div key={item.id} className={`bubble ${item.kind}`}>
                {item.text}
                {item.kind === 'notice' && item.retry && (
                  <button className="pill sm" style={{ marginLeft: 10 }} onClick={convo.retry}>
                    Retry
                  </button>
                )}
              </div>
            )
          })}
        </div>
        <div className="talk-foot">
          {typing ? (
            <div className="composer">
              <input
                autoFocus
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && submit()}
                placeholder={t.typeInstead}
              />
              <button className="round-btn ink" onClick={submit} aria-label={t.send}>
                <SendHorizontal size={20} />
              </button>
            </div>
          ) : (
            <div className={`talk-status ${convo.phase === 'listening' ? 'live' : ''}`}>{statusText(convo.phase, t)}</div>
          )}
          <div className="row" style={{ gap: 26 }}>
            <button className="round-btn" onClick={() => setTyping(!typing)} aria-label={t.typeInstead}>
              <Keyboard size={20} />
            </button>
            <MicOrb phase={convo.phase} level={convo.level} onTap={convo.tap} label={t.tapToSpeak} />
            <span style={{ width: 44 }} />
          </div>
        </div>
      </div>
    </div>
  )
}
