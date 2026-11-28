import { Check } from 'lucide-react'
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
      <div className="head">
        <div className="orb-hide-desktop">
          <Orb size={88} />
        </div>
        <div className="display">{t.langTitle}</div>
        <p className="body">{t.langSubtitle}</p>
      </div>
      <div className="lang-grid">
        {languages.map((lang) => {
          const on = lang.code === language
          return (
            <button key={lang.code} className={`lang-tile ${on ? 'on' : ''}`} onClick={() => choose(lang.code)} aria-pressed={on}>
              <span className="lang-native">{lang.native}</span>
              <span className="tiny">{lang.name}</span>
              {on && (
                <span className="lang-check">
                  <Check size={13} strokeWidth={3} />
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className="spacer" />
      <div className="sticky-cta">
        <button className="btn block" onClick={onNext}>
          {t.continue}
        </button>
      </div>
    </div>
  )
}
