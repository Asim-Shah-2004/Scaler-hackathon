import { ArrowLeft, CalendarCheck2, Check, EyeOff, Mic, Volume2 } from 'lucide-react'
import { useState } from 'react'
import { api } from '../lib/api'
import { SpeechPlayer } from '../lib/player'
import { useApp } from '../state'

const FALLBACK_LANGUAGES = [
  { code: 'hi-IN', name: 'Hindi', native: 'हिन्दी' },
  { code: 'en-IN', name: 'English', native: 'English' },
]

const player = new SpeechPlayer()

function Slide({ step }: { step: number }) {
  const { t } = useApp()
  const slides = [
    { icon: Mic, tone: 'lilac', title: t.slide1Title, body: t.slide1Body, quote: '“पीरियड्स में बहुत दर्द होता है…”' },
    { icon: CalendarCheck2, tone: 'sky', title: t.slide2Title, body: t.slide2Body, quote: 'Tue, 11:30 AM · Video consult' },
    { icon: EyeOff, tone: 'sage', title: t.slide3Title, body: t.slide3Body, quote: 'You have a reminder' },
  ]
  const slide = slides[step]
  const Icon = slide.icon
  return (
    <div className="col" style={{ gap: 14, animation: 'rise .3s ease-out' }} key={step}>
      <div className="h1">{slide.title}</div>
      <p className="muted" style={{ fontSize: 16 }}>
        {slide.body}
      </p>
      <div className={`box ${slide.tone}`} style={{ marginTop: 12, padding: 22, minHeight: 220 }}>
        <div className="disc lg">
          <Icon size={24} />
        </div>
        <div className="box" style={{ marginTop: 40, fontWeight: 700, fontSize: 17 }}>
          {slide.quote}
        </div>
      </div>
    </div>
  )
}

export function Onboarding({ onDone }: { onDone: () => void }) {
  const { t, config, language, setLanguage } = useApp()
  const [step, setStep] = useState(-1)
  const languages = config?.languages ?? FALLBACK_LANGUAGES

  const choose = (code: string) => {
    setLanguage(code)
    if (config?.voice.tts) player.playUrl(api.greetingUrl(code)).catch(() => undefined)
  }

  const next = () => (step >= 2 ? onDone() : setStep(step + 1))

  return (
    <div className="screen gradient-top" style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', paddingBottom: 0 }}>
      <div className="row" style={{ height: 44 }}>
        {step >= 0 && (
          <button className="round-btn" onClick={() => setStep(step - 1)} aria-label="Back">
            <ArrowLeft size={20} />
          </button>
        )}
        <span className="grow" />
        {step >= 0 && (
          <button className="chip" onClick={onDone}>
            {t.skip}
          </button>
        )}
      </div>
      <div className="grow" style={{ marginTop: 18 }}>
        {step < 0 ? (
          <div className="col" style={{ gap: 14 }}>
            <div className="row" style={{ gap: 12 }}>
              <img src="/icon.svg" width={44} height={44} alt="" />
              <div className="h3" style={{ letterSpacing: '.08em' }}>
                CARE RELAY
              </div>
            </div>
            <div className="h1">{t.tagline}</div>
            <div className="section-title" style={{ margin: '14px 2px 0' }}>
              <span>{t.chooseLanguage}</span>
              {config?.voice.tts && <Volume2 size={18} className="muted" />}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {languages.map((lang) => (
                <button
                  key={lang.code}
                  className={`box tap ${language === lang.code ? 'ink' : ''}`}
                  style={{ textAlign: 'left', padding: 14 }}
                  onClick={() => choose(lang.code)}
                >
                  <div className="row">
                    <div className="grow">
                      <div style={{ fontSize: 18, fontWeight: 700 }}>{lang.native}</div>
                      <div className="tiny" style={{ opacity: 0.6 }}>
                        {lang.name}
                      </div>
                    </div>
                    {language === lang.code && <Check size={18} />}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <Slide step={step} />
        )}
      </div>
      <div className="col sticky-cta" style={{ marginTop: 20 }}>
        {step >= 0 && (
          <div className="row" style={{ gap: 5 }}>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                style={{
                  width: i === step ? 24 : 6,
                  height: 6,
                  borderRadius: 4,
                  background: i === step ? 'var(--accent)' : '#fff',
                  transition: 'width .25s',
                }}
              />
            ))}
          </div>
        )}
        <button className="pill block accent" onClick={next}>
          {step < 0 ? t.continue : step >= 2 ? t.getStarted : t.next}
        </button>
      </div>
    </div>
  )
}
