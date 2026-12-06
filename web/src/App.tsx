import { Download, RefreshCw } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { AuthFrame } from './components/AuthFrame'
import { Sheet } from './components/Sheet'
import type { Feature } from './components/FeatureHub'
import { MiniVoice } from './components/MiniVoice'
import { Sidebar } from './components/Sidebar'
import { Tour } from './components/Tour'
import { hasSession } from './lib/api'
import { hideNativeSplash } from './lib/boot'
import { fmt } from './lib/i18n'
import { read, write } from './lib/storage'
import type { UiAction } from './lib/types'
import { openDownload, useUpdates } from './lib/updates'
import { guides, homeSteps } from './lib/guides'
import './styles/discover.css'
import { useVoiceSession, VoiceSessionProvider } from './lib/voiceSession'
import { Asha } from './screens/Asha'
import { CareTeam } from './screens/CareTeam'
import { Chat } from './screens/Chat'
import { Clinics } from './screens/Clinics'
import { Coordinator } from './screens/Coordinator'
import { Cycle, type CycleRequest } from './screens/Cycle'
import { Home, type FirstTask } from './screens/Home'
import { Language } from './screens/Language'
import { Login } from './screens/Login'
import { Nutrition, type NutritionRequest } from './screens/Nutrition'
import { Onboarding } from './screens/Onboarding'
import { Profile } from './screens/Profile'
import { Reminders } from './screens/Reminders'
import { Splash } from './screens/Splash'
import { Visits } from './screens/Visits'
import { Voice } from './screens/Voice'
import { WatchData } from './screens/WatchData'
import type { WorkspaceRequest } from './screens/Workspace'
import { linkedWorkspacePanel, useApp } from './state'

const loadWorkspace = () => import('./screens/Workspace')
const Workspace = lazy(() => loadWorkspace().then((module) => ({ default: module.Workspace })))

function Guides({ tour, onTourDone }: { tour: boolean; onTourDone: () => void }) {
  const { t, route, overlay } = useApp()
  const { active } = useVoiceSession()
  if (tour && route === 'home' && !overlay && !active) return <Tour key="home" steps={homeSteps(t)} onDone={onTourDone} />
  return null
}

function PatientApp() {
  const [cycleRequest, setCycleRequest] = useState<CycleRequest | null>(null)
  const cycleRequestShown = useCallback(() => setCycleRequest(null), [])
  const { profile, route, overlay, go, open, setLanguage, refresh, getView, selectBodyRegion, selectWorkspacePanel } = useApp()
  const [tour, setTour] = useState(read('cr.tour', false))
  const [onboarding, setOnboarding] = useState(!profile?.onboarded)
  const [workspaceRequest, setWorkspaceRequest] = useState<WorkspaceRequest | null>(() => {
    const mode = linkedWorkspacePanel()
    return mode ? { mode, fromOutside: true } : null
  })
  const [workspaceOpened, setWorkspaceOpened] = useState(false)
  const [cycleOpened, setCycleOpened] = useState(false)
  const [chatOpened, setChatOpened] = useState(false)
  const [clinicRequest, setClinicRequest] = useState<{ city?: string; providerIndex?: number } | null>(null)
  const [nutritionRequest, setNutritionRequest] = useState<NutritionRequest>(null)

  const openTool = useCallback((mode: WorkspaceRequest['mode']) => {
    setWorkspaceRequest({ mode, fromOutside: getView().route !== 'workspace' })
    selectWorkspacePanel(mode)
    selectBodyRegion()
    go('workspace')
    open(null)
  }, [getView, go, open, selectBodyRegion, selectWorkspacePanel])
  const openTask = useCallback((task: FirstTask) => {
    if (task === 'doctor' || task === 'report') {
      openTool(task === 'doctor' ? 'providers' : 'documents')
      return
    }
    go('cycle')
    setCycleRequest(task === 'period' ? { type: 'open_period_log' } : { type: 'open_cycle_view', panel: 'checkin' })
  }, [go, openTool])

  const openFeature = useCallback((feature: Feature) => {
    if (feature === 'doctors' || feature === 'reports') {
      openTool(feature === 'doctors' ? 'providers' : 'documents')
      return
    }
    if (feature === 'body' || feature === 'research' || feature === 'summary') {
      openTool(feature)
      return
    }
    if (feature === 'clinics') setClinicRequest({})
    if (feature === 'nutrition') setNutritionRequest(null)
    go(feature)
    open(null)
  }, [go, open, openTool])

  useEffect(() => { if (route === 'cycle') setCycleOpened(true) }, [route])
  useEffect(() => { if (overlay?.kind === 'chat') setChatOpened(true) }, [overlay])

  useEffect(() => {
    if (route === 'workspace') {
      setWorkspaceOpened(true)
      if (workspaceRequest && !getView().workspacePanel) selectWorkspacePanel(workspaceRequest.mode)
    }
  }, [getView, route, selectWorkspacePanel, workspaceRequest])

  useEffect(() => {
    if (onboarding) return
    const timer = window.setTimeout(() => { void loadWorkspace().catch(() => undefined) }, 1000)
    return () => window.clearTimeout(timer)
  }, [onboarding])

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
      if (action.type === 'show_body_map' || action.type === 'open_document_review' || action.type === 'open_research' || action.type === 'open_care_summary' || action.type === 'find_providers') {
        const request: WorkspaceRequest = action.type === 'show_body_map' ? { mode: 'body', region: action.region }
          : action.type === 'find_providers' ? { mode: 'providers', city: action.city, specialty: action.specialty }
            : action.type === 'open_research' ? { mode: 'research', topic: action.topic, lessonStep: action.step }
              : { mode: action.type === 'open_document_review' ? 'documents' : 'summary' }
        setWorkspaceRequest({ ...request, fromOutside: getView().route !== 'workspace' })
        selectWorkspacePanel(request.mode)
        selectBodyRegion(action.type === 'show_body_map' ? action.region ?? undefined : undefined)
        go('workspace')
        open(null)
      }
      if (action.type === 'open_provider_details') {
        if (getView().route === 'clinics') {
          setClinicRequest({ providerIndex: action.index })
          open(null)
        } else if (getView().route === 'workspace' && getView().workspacePanel === 'providers') {
          setWorkspaceRequest({ mode: 'providers', providerIndex: action.index })
          open(null)
        }
      }
      if (action.type === 'edit_body_map' && getView().route === 'workspace' && getView().workspacePanel === 'body') {
        setWorkspaceRequest({ mode: 'body', edit: action.operation })
      }
      if (action.type === 'navigate') {
        if (action.screen === 'chat') open({ kind: 'chat', tour: action.tour, tourId: action.tour ? performance.now() : undefined })
        else {
          if (action.screen === 'clinics') setClinicRequest({ city: action.city })
          if (action.screen === 'nutrition') setNutritionRequest(action)
          go(action.screen)
          open(null)
        }
      }
      if (action.type === 'open_period_log' || action.type === 'open_cycle_view') {
        go('cycle')
        open(null)
        setCycleRequest(action)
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
    [go, open, setLanguage, refresh, getView, selectBodyRegion, selectWorkspacePanel],
  )

  if (onboarding)
    return (
      <AuthFrame>
        <Onboarding
          onDone={task => {
            setOnboarding(false)
            if (task) openTask(task)
          }}
        />
      </AuthFrame>
    )
  return (
    <VoiceSessionProvider onUi={onUi}>
    <div className={`frame ${route === 'home' ? 'frame-landing' : ''} ${profile?.discreet ? 'discreet' : ''}`}>
      {route !== 'home' && <Sidebar />}
      <main className="content">
      {route === 'home' && <Home />}
      {route === 'visits' && <Visits onFindDoctor={() => openTool('providers')} />}
      {route === 'reminders' && <Reminders />}
      {(route === 'cycle' || cycleOpened) && <div hidden={route !== 'cycle'}><Cycle requested={cycleRequest} onRequestShown={cycleRequestShown} /></div>}
      {route === 'care' && <CareTeam />}
      {route === 'clinics' && <Clinics request={clinicRequest} onFindDoctor={() => openTool('providers')} />}
      {route === 'nutrition' && <Nutrition request={nutritionRequest} /> }
      {route === 'watch' && <WatchData />}
      {route === 'profile' && <Profile onTour={startTour} />}
      {(route === 'workspace' || workspaceOpened) && (
        <div hidden={route !== 'workspace'}>
          <Suspense fallback={null}><Workspace requested={workspaceRequest} /></Suspense>
        </div>
      )}
      </main>
      {overlay?.kind === 'voice' && <Voice seed={overlay.seed} />}
      {(overlay?.kind === 'chat' || chatOpened) && <div hidden={overlay?.kind !== 'chat'}><Chat seed={overlay?.kind === 'chat' ? overlay.seed : undefined} tour={overlay?.tour} tourId={overlay?.tourId} onFeature={openFeature} /></div>}
      <Guides tour={tour} onTourDone={endTour} />
      {route !== 'workspace' && route !== 'home' && route !== 'clinics' && <MiniVoice />}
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
