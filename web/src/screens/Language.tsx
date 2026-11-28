import { Check, Volume2 } from 'lucide-react'
import { Orb } from '../components/Orb'
import { api } from '../lib/api'
import { SpeechPlayer } from '../lib/player'
import { useApp } from '../state'

const FALLBACK = [
  { code: 'en-IN', name: 'English', native: 'English' },
  { code: 'hi-IN', name: 'Hindi', native: 'हिन्दी' },
]

const player = new SpeechPlayer()

export function Language({ onNext }: { onNext: () => void }) {
  const { t, config, language, setLanguage } = useApp()
  const languages = config?.languages ?? FALLBACK

  const choose = (code: string) => {
    setLanguage(code)
    if (config?.voice.tts) player.playUrl(api.greetingUrl(code)).catch(() => undefined)
  }

  return (
    <div className="page fill">
      <div className="row orb-hide-desktop" style={{ marginTop: 6 }}>
        <Orb size={64} still />
        <div className="grow">
          <div className="eyebrow">{t.brand}</div>
        </div>
        {config?.voice.tts && <Volume2 size={20} color="var(--forest)" />}
      </div>
      <div className="display" style={{ marginTop: 22 }}>
        {t.langTitle}
      </div>
      <p className="body" style={{ marginTop: 10 }}>
        {t.langSubtitle}
      </p>
      <div className="stack" style={{ marginTop: 22, gap: 10 }}>
        {languages.map((lang) => {
          const on = lang.code === language
          return (
            <button
              key={lang.code}
              className="card tap row"
              style={{ padding: '14px 16px', borderColor: on ? 'var(--sage)' : undefined, background: on ? 'var(--mist)' : undefined }}
              onClick={() => choose(lang.code)}
              aria-pressed={on}
            >
              <div className="grow">
                <div className="subtitle">{lang.native}</div>
                <div className="tiny">{lang.name}</div>
              </div>
              {on && (
                <span className="glyph-sm" style={{ background: 'var(--sage)', color: '#fff', width: 28, height: 28, borderRadius: 14 }}>
                  <Check size={16} />
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className="spacer" />
      <div className="sticky-cta">
        <button className="btn block" onClick={onNext}>
          {t.next}
        </button>
      </div>
    </div>
  )
}
