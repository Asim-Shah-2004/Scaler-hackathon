import { Download, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { AuthFrame } from './components/AuthFrame'
import { Sheet } from './components/Sheet'
import { MiniVoice } from './components/MiniVoice'
import { Sidebar } from './components/Sidebar'
import { Tour } from './components/Tour'
import { hasSession } from './lib/api'
import { hideNativeSplash } from './lib/boot'
import { fmt } from './lib/i18n'
import { read, write } from './lib/storage'
import type { UiAction } from './lib/types'
import { openDownload, useUpdates } from './lib/updates'
import { guides, homeSteps, pageSteps } from './lib/guides'
import { useVoiceSession, VoiceSessionProvider } from './lib/voiceSession'
import { Asha } from './screens/Asha'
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
import { useApp, type Route } from './state'

function Guides({ tour, onTourDone }: { tour: boolean; onTourDone: () => void }) {
  const { t, route, overlay } = useApp()
  const { active } = useVoiceSession()
  const [page, setPage] = useState<Route | null>(null)

  useEffect(() => {
    setPage(null)
    if (tour || overlay || active || guides.seen(route)) return
    const timer = window.setTimeout(() => setPage(route), 500)
    return () => window.clearTimeout(timer)
  }, [route, tour, overlay, active])

  if (overlay) return null
  if (tour && route === 'home') return <Tour key="home" steps={homeSteps(t)} onDone={onTourDone} />
  if (page && page === route && !active)
    return (
      <Tour
        key={page}
        steps={pageSteps(t, page)}
        onDone={() => {
          guides.done(page)
          setPage(null)
        }}
      />
    )
  return null
}

function PatientApp() {
  const { profile, route, overlay, go, open, setLanguage, refresh } = useApp()
  const [tour, setTour] = useState(read('cr.tour', false))
  const [onboarding, setOnboarding] = useState(!profile?.onboarded)

  useEffect(() => {
    if (profile && !profile.onboarded) setOnboarding(true)
  }, [profile])

  const startTour = () => {
    guides.reset()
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
          go(action.screen)
          open(null)
        }
      }
      if (action.type === 'set_language') setLanguage(action.language)
      if (action.type === 'set_discreet') refresh().catch(() => undefined)
      if (action.type === 'start_tour') {
        go('home')
        open(null)
        guides.reset()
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
  return (
    <VoiceSessionProvider onUi={onUi}>
    <div className={`frame ${profile?.discreet ? 'discreet' : ''}`}>
      <Sidebar />
      <main className="content">
      {route === 'home' && <Home />}
      {route === 'visits' && <Visits />}
      {route === 'reminders' && <Reminders />}
      {route === 'cycle' && <Cycle />}
      {route === 'care' && <CareTeam />}
      {route === 'clinics' && <Clinics />}
      {route === 'profile' && <Profile onTour={startTour} />}
      </main>
      {overlay?.kind === 'voice' && <Voice seed={overlay.seed} />}
      {overlay?.kind === 'chat' && <Chat seed={overlay.seed} />}
      <Guides tour={tour} onTourDone={endTour} />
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
  const { profile, toastText, config } = useApp()
  const [splash, setSplash] = useState(true)
  const [minShown, setMinShown] = useState(false)
  const [langDone, setLangDone] = useState(read('cr.langDone', false))
  const signedIn = Boolean(profile) && hasSession()

  useEffect(() => {
    hideNativeSplash()
    const min = window.setTimeout(() => setMinShown(true), 700)
    const max = window.setTimeout(() => setSplash(false), 2500)
    return () => {
      window.clearTimeout(min)
      window.clearTimeout(max)
    }
  }, [])

  useEffect(() => {
    if (minShown && config) setSplash(false)
  }, [minShown, config])

  let body
  if (splash) body = <Splash />
  else if (signedIn)
    body =
      profile?.role === 'coordinator' ? (
        <div className="content">
          <Coordinator />
        </div>
      ) : profile?.role === 'asha' ? (
        <div className="content">
          <Asha />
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
