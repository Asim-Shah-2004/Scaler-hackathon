import { Mic, Square } from 'lucide-react'
import type { Phase } from '../lib/useConversation'

interface Props {
  phase: Phase
  level?: number
  size?: 'sm' | 'md' | 'lg'
  onTap: () => void
  label: string
}

const BAR_SHAPE = [0.45, 0.8, 1, 0.7, 0.5]

export function MicOrb({ phase, level = 0, size = 'md', onTap, label }: Props) {
  const sizeClass = size === 'md' ? '' : size
  return (
    <button className={`orb ${sizeClass} ${phase}`} onClick={onTap} aria-label={label} aria-pressed={phase === 'listening'}>
      {phase === 'idle' && (
        <>
          <span className="ring" />
          <span className="ring r2" />
          <Mic size={size === 'lg' ? 46 : size === 'sm' ? 26 : 36} strokeWidth={2.2} />
        </>
      )}
      {phase === 'listening' && (
        <>
          <span className="level" style={{ transform: `scale(${1 + level * 0.6})` }} />
          <span className="bars">
            {BAR_SHAPE.map((shape, index) => (
              <i key={index} style={{ height: `${8 + shape * level * 26 + (index % 2) * 2}px` }} />
            ))}
          </span>
        </>
      )}
      {phase === 'thinking' && <span className="spinner" />}
      {phase === 'speaking' && <Square size={size === 'lg' ? 34 : 26} fill="#fff" strokeWidth={0} />}
    </button>
  )
}
