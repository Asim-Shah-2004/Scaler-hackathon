import { LocateFixed, Volume2 } from 'lucide-react'
import { useState } from 'react'
import { Orb } from '../components/Orb'
import { VoiceField } from '../components/VoiceField'
import { WhatsappConnection } from '../components/WhatsappConnection'
import { api } from '../lib/api'
import { SpeechPlayer } from '../lib/player'
import { fmt, type StringKey } from '../lib/i18n'
import { useApp } from '../state'

const TOPICS: StringKey[] = [
  'topicPeriods',
  'topicPcos',
  'topicPregnancy',
  'topicFertility',
  'topicMenopause',
  'topicMood',
  'topicMedicines',
]

const player = new SpeechPlayer()

export function Onboarding({ onDone }: { onDone: () => void }) {
  const { t, profile, config, language, setProfile, toast } = useApp()
  const [step, setStep] = useState(0)
  const [name, setName] = useState(profile?.name ?? '')
  const [city, setCity] = useState(profile?.city ?? '')
  const [topics, setTopics] = useState<string[]>([])
  const [discreet, setDiscreet] = useState(Boolean(profile?.discreet))
  const [speaking, setSpeaking] = useState(false)
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null)

  const screens = [
    { title: t.ob1Title, body: t.ob1Body },
    { title: t.ob2Title, body: t.ob2Body },
    { title: t.ob3Title, body: t.ob3Body },
    { title: t.ob4Title, body: t.ob4Body },
  ]
  const current = screens[step]

  const readAloud = async () => {
    if (!config?.voice.tts) return
    setSpeaking(true)
    await player
      .playUrl(await api.speakUrl(`${current.title} ${current.body}`, language))
      .catch(() => undefined)
    setSpeaking(false)
  }

  const locate = () =>
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude })
        toast(t.locationSaved)
      },
      () => toast(t.micBlocked),
      { timeout: 8000 },
    )

  const finish = async () => {
    const saved = await api
      .updateMe({
        name: name.trim() || null,
        city: city.trim() || null,
        topics,
        discreet,
        onboarded: true,
        ...(coords ?? {}),
      } as never)
      .catch(() => null)
    if (saved) setProfile(saved)
    onDone()
  }

  const next = () => (step === screens.length - 1 ? finish() : setStep(step + 1))

  return (
    <div className="page fill">
      <div className="topbar">
        <span className="small strong grow">{fmt(t.stepOf, { n: step + 1, total: screens.length })}</span>
        <button className="link" onClick={finish}>
          {t.skipForNow}
        </button>
      </div>
      <div className="progress" style={{ marginTop: 8 }}>
        <i style={{ width: `${((step + 1) / screens.length) * 100}%` }} />
      </div>
      <div key={step} style={{ animation: 'enter .35s ease-out' }}>
        <div className="head" style={{ marginTop: 36 }}>
          <div className="orb-stage">
            <Orb size={120} speaking={speaking} />
          </div>
          <div className="display" style={{ marginTop: 14 }}>{current.title}</div>
          <p className="body">{current.body}</p>
          {config?.voice.tts && (
            <button className="link" onClick={readAloud}>
              <Volume2 size={18} /> {t.readAloud}
            </button>
          )}
        </div>
        <div>
          {step === 0 && <VoiceField label={t.ob1Field} value={name} onChange={setName} />}
          {step === 1 && (
            <div className="stack">
              <VoiceField label={t.ob2Field} value={city} onChange={setCity} />
              <button className="link" onClick={locate}>
                <LocateFixed size={18} /> {coords ? t.locationSaved : t.useLocation}
              </button>
            </div>
          )}
          {step === 2 && (
            <div className="chips" style={{ justifyContent: 'center' }}>
              {TOPICS.map((key) => {
                const on = topics.includes(key)
                return (
                  <button
                    key={key}
                    className={`chip ${on ? 'on' : ''}`}
                    aria-pressed={on}
                    onClick={() => setTopics(on ? topics.filter((k) => k !== key) : [...topics, key])}
                  >
                    {t[key]}
                  </button>
                )
              })}
            </div>
          )}
          {step === 3 && (
            <div className="stack">
              <button className="card tap row" onClick={() => setDiscreet(!discreet)} aria-pressed={discreet}>
                <span className="grow strong">{t.discreetOn}</span>
                <span className={`toggle ${discreet ? 'on' : ''}`} />
              </button>
              <WhatsappConnection />
            </div>
          )}
        </div>
      </div>
      <div className="spacer" />
      <div className="sticky-cta">
        <button className="btn block" onClick={next}>
          {step === screens.length - 1 ? t.letsBegin : t.continue}
        </button>
      </div>
    </div>
  )
}
