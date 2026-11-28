import { Maximize2, Mic, X } from 'lucide-react'
import { useVoiceSession } from '../lib/voiceSession'
import { useApp } from '../state'
import { Orb } from './Orb'

export function MiniVoice() {
  const { t, open, overlay } = useApp()
  const { convo, active, end } = useVoiceSession()
  if (!active || overlay?.kind === 'voice') return null
  const status = { idle: t.statusIdle, listening: t.statusListening, thinking: t.statusThinking, speaking: t.statusSpeaking }[
    convo.phase
  ]
  const last = [...convo.items].reverse().find((item) => item.kind === 'assistant' || item.kind === 'user')
  const caption = convo.phase === 'listening' ? convo.heard : last && 'text' in last ? last.text : ''
  return (
    <div className="mini-voice" role="region" aria-label={t.voiceEyebrow} aria-live="polite">
      <button className="mini-orb" onClick={() => open({ kind: 'voice' })} aria-label={t.talkTo}>
        <Orb size={46} level={convo.level} speaking={convo.phase === 'speaking'} />
      </button>
      <button className="mini-text" onClick={() => open({ kind: 'voice' })}>
        <span className="mini-status">
          <span className={`live-dot ${convo.phase === 'listening' ? 'on' : ''}`} /> {status}
        </span>
        {caption && <span className="mini-caption">{caption}</span>}
      </button>
      <button
        className={`round mini-btn ${convo.phase === 'listening' ? 'sage' : ''}`}
        onClick={convo.tap}
        aria-label={status}
        aria-pressed={convo.phase === 'listening'}
      >
        <Mic size={18} />
      </button>
      <button className="round mini-btn muted" onClick={() => open({ kind: 'voice' })} aria-label={t.talkTo}>
        <Maximize2 size={16} />
      </button>
      <button className="round mini-btn clay" onClick={end} aria-label={t.endConversation}>
        <X size={18} />
      </button>
    </div>
  )
}
