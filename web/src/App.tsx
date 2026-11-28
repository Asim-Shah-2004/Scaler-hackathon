import { Download, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { AuthFrame } from './components/AuthFrame'
import { Sheet } from './components/Sheet'
import { MiniVoice } from './components/MiniVoice'
import { Sidebar } from './components/Sidebar'
import { Tour } from './components/Tour'
import { hasSession } from './lib/api'
import { fmt } from './lib/i18n'
import { read, write } from './lib/storage'
import type { UiAction } from './lib/types'
import { openDownload, useUpdates } from './lib/updates'
import { VoiceSessionProvider } from './lib/voiceSession'
import { CareTeam } from './screens/CareTeam'
import { Chat } from './screens/Chat'
import { Clinics } from './screens/Clinics'
import { Coordinator } from './screens/Coordinator'
import { Cycle } from './screens/Cycle'
import { Home } from './screens/Home'
import { Language } from './screens/Language'
import { Login } from './screens/Login'
import { Onboarding } from './screens/Onboarding'
import { Profile } from './screens/Profile'
import { Reminders } from './screens/Reminders'
import { Splash } from './screens/Splash'
import { Visits } from './screens/Visits'
import { Voice } from './screens/Voice'
import { useApp } from './state'

function Hidden({ onReveal }: { onReveal: () => void }) {
  const { t } = useApp()
  return (
    <div className="page" onDoubleClick={onReveal}>
      <div className="display" style={{ marginTop: 20 }}>{t.hiddenTitle}</div>
      <div className="card" style={{ marginTop: 20, padding: '4px 18px' }}>
        {[t.hiddenLine1, t.hiddenLine2, t.hiddenLine3].map((line) => (
          <div key={line} className="list-row">{line}</div>
        ))}
      </div>
      <p className="tiny" style={{ marginTop: 16 }}>{t.hiddenHint}</p>
    </div>
  )
}

function PatientApp() {
  const { profile, route, overlay, go, open, setLanguage, refresh } = useApp()
  const [hidden, setHidden] = useState(false)
  const [tour, setTour] = useState(read('cr.tour', false))
  const [onboarding, setOnboarding] = useState(!profile?.onboarded)

  useEffect(() => {
    if (profile && !profile.onboarded) setOnboarding(true)
  }, [profile])

  const startTour = () => {
    write('cr.tour', true)
    go('home')
    window.setTimeout(() => setTour(true), 450)
  }
  const endTour = () => {
    write('cr.tour', false)
    setTour(false)
  }

  const onUi = useCallback(
    (action: UiAction) => {
      if (action.type === 'navigate') {
        if (action.screen === 'chat') open({ kind: 'chat' })
        else {
          setHidden(false)
          go(action.screen)
          open(null)
        }
      }
      if (action.type === 'set_language') setLanguage(action.language)
      if (action.type === 'set_discreet') refresh().catch(() => undefined)
      if (action.type === 'start_tour') {
        go('home')
        open(null)
        write('cr.tour', true)
        window.setTimeout(() => setTour(true), 450)
      }
    },
    [go, open, setLanguage, refresh],
  )

  if (onboarding)
    return (
      <AuthFrame>
        <Onboarding
          onDone={() => {
            setOnboarding(false)
            startTour()
          }}
        />
      </AuthFrame>
    )
  if (hidden) return <Hidden onReveal={() => setHidden(false)} />
  return (
    <VoiceSessionProvider onUi={onUi}>
    <div className="frame">
      <Sidebar />
      <main className="content">
      {route === 'home' && <Home onHide={() => setHidden(true)} />}
      {route === 'visits' && <Visits />}
      {route === 'reminders' && <Reminders />}
      {route === 'cycle' && <Cycle />}
      {route === 'care' && <CareTeam />}
      {route === 'clinics' && <Clinics />}
      {route === 'profile' && <Profile onTour={startTour} />}
      </main>
      {overlay?.kind === 'voice' && <Voice seed={overlay.seed} />}
      {overlay?.kind === 'chat' && <Chat seed={overlay.seed} />}
      {tour && route === 'home' && !overlay && !hidden && <Tour onDone={endTour} />}
      <MiniVoice />
    </div>
    </VoiceSessionProvider>
  )
}

function Updates() {
  const { t, overlay } = useApp()
  const { webReady, apk, dismissApk, reload } = useUpdates(Boolean(overlay))
  return (
    <>
      {webReady && !overlay && (
        <div className="banner" role="status">
          <span className="grow small" style={{ color: '#fff' }}>{t.updateReady}</span>
          <button className="btn sm" onClick={reload}>
            <RefreshCw size={15} /> {t.refresh}
          </button>
        </div>
      )}
      <Sheet open={Boolean(apk) && !overlay} onClose={dismissApk}>
        {apk && (
          <div className="stack">
            <div className="title">{t.appUpdate}</div>
            <p className="body">{fmt(t.appUpdateBody, { v: apk.version })}</p>
            {apk.notes && <p className="small">{apk.notes}</p>}
            <button className="btn block" onClick={() => openDownload(apk.url)}>
              <Download size={18} /> {t.download}
            </button>
            <button className="btn ghost block" onClick={dismissApk}>
              {t.later}
            </button>
          </div>
        )}
      </Sheet>
    </>
  )
}

export function App() {
  const { profile, toastText } = useApp()
  const [splash, setSplash] = useState(true)
  const [langDone, setLangDone] = useState(read('cr.langDone', false))
  const signedIn = Boolean(profile) && hasSession()

  useEffect(() => {
    const timer = window.setTimeout(() => setSplash(false), 1300)
    return () => window.clearTimeout(timer)
  }, [])

  let body
  if (splash) body = <Splash />
  else if (signedIn)
    body =
      profile?.role === 'coordinator' ? (
        <div className="content">
          <Coordinator />
        </div>
      ) : (
        <PatientApp />
      )
  else if (!langDone)
    body = (
      <AuthFrame>
        <Language
          onNext={() => {
            write('cr.langDone', true)
            setLangDone(true)
          }}
        />
      </AuthFrame>
    )
  else
    body = (
      <AuthFrame>
        <Login onBack={() => setLangDone(false)} />
      </AuthFrame>
    )

  return (
    <div className="shell">
      {body}
      {!splash && <Updates />}
      {toastText && <div className="toast">{toastText}</div>}
    </div>
  )
}
