import { Capacitor } from '@capacitor/core'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, hasSession, onSessionExpired, setSession } from './lib/api'
import { strings, type Strings } from './lib/i18n'
import { syncReminders } from './lib/notify'
import { signOutPhone } from './lib/phoneAuth'
import { read, write } from './lib/storage'
import type { AnatomyModel } from './lib/anatomy'
import type { AppConfig, BodyRegion, CyclePanel, Home, LessonTopic, Profile, WorkspacePanel } from './lib/types'

export type Route = 'home' | 'visits' | 'reminders' | 'cycle' | 'care' | 'clinics' | 'profile' | 'workspace' | 'nutrition' | 'watch'
export type Overlay = { kind: 'voice' | 'chat'; seed?: string; tour?: 'start' | 'next' | 'previous' | 'end'; tourId?: number } | null
export type AppView = { route: Route; overlay: Overlay; revision: number; bodyRegion?: BodyRegion; workspacePanel?: WorkspacePanel; anatomyTopic?: LessonTopic; anatomyModel?: AnatomyModel; cyclePanel?: CyclePanel; cycleDay?: string; cycleEditing?: boolean }

function linkedRoute(): Route {
  const requested = new URLSearchParams(window.location.search).get('open')
  if (requested === 'visits' || requested === 'reminders' || requested === 'profile' || requested === 'cycle' || requested === 'watch') return requested
  return linkedWorkspacePanel() ? 'workspace' : 'home'
}

export function linkedWorkspacePanel(): WorkspacePanel | undefined {
  const view = new URLSearchParams(window.location.search).get('open')
  if (view === 'body' || view === 'documents' || view === 'summary' || view === 'research' || view === 'providers') return view
}

interface AppState {
  config: AppConfig | null
  profile: Profile | null
  home: Home | null
  language: string
  t: Strings
  route: Route
  overlay: Overlay
  getView: () => AppView
  selectBodyRegion: (region?: BodyRegion) => void
  selectWorkspacePanel: (panel?: WorkspacePanel) => void
  setAnatomyView: (topic?: LessonTopic, model?: AnatomyModel) => void
  setCycleView: (panel?: CyclePanel, day?: string, editing?: boolean) => void
  toastText: string | null
  setLanguage: (code: string) => void
  setProfile: (profile: Profile) => void
  refresh: () => Promise<void>
  go: (route: Route) => void
  back: () => void
  open: (overlay: Overlay) => void
  close: () => void
  toast: (text: string) => void
  signIn: (token: string, profile: Profile) => void
  signOut: () => void
  toggleDiscreet: () => void
}

const Context = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [profile, setProfileState] = useState<Profile | null>(read<Profile | null>('cr.profile', null))
  const [home, setHome] = useState<Home | null>(null)
  const [language, setLanguageState] = useState(read('cr.language', 'en-IN'))
  const [route, setRoute] = useState<Route>(linkedRoute)
  const [overlay, setOverlay] = useState<Overlay>(() => new URLSearchParams(window.location.search).get('open') === 'chat' ? { kind: 'chat' } : null)
  const view = useRef<AppView>({ route, overlay, revision: 0 })
  const trail = useRef<{ route: Route; overlay: Overlay; scroll: number }[]>([])
  const [toastText, setToastText] = useState<string | null>(null)
  const toastTimer = useRef(0)

  const getView = useCallback(() => view.current, [])
  const selectBodyRegion = useCallback((bodyRegion?: BodyRegion) => {
    view.current = { ...view.current, bodyRegion, revision: view.current.revision + 1 }
  }, [])
  const selectWorkspacePanel = useCallback((workspacePanel?: WorkspacePanel) => {
    view.current = { ...view.current, workspacePanel, revision: view.current.revision + 1 }
  }, [])
  const setAnatomyView = useCallback((anatomyTopic?: LessonTopic, anatomyModel?: AnatomyModel) => {
    if (view.current.anatomyTopic === anatomyTopic && view.current.anatomyModel === anatomyModel) return
    view.current = { ...view.current, anatomyTopic, anatomyModel, revision: view.current.revision + 1 }
  }, [])
  const setCycleView = useCallback((cyclePanel?: CyclePanel, cycleDay?: string, cycleEditing = false) => {
    if (view.current.cyclePanel === cyclePanel && view.current.cycleDay === cycleDay && view.current.cycleEditing === cycleEditing) return
    view.current = { ...view.current, cyclePanel, cycleDay, cycleEditing, revision: view.current.revision + 1 }
  }, [])
  const go = useCallback((next: Route) => {
    if (view.current.route === next) return
    trail.current = [...trail.current.slice(-19), { route: view.current.route, overlay: view.current.overlay ? { kind: view.current.overlay.kind } : null, scroll: window.scrollY }]
    view.current = { ...view.current, route: next, revision: view.current.revision + 1 }
    setRoute(next)
    window.scrollTo(0, 0)
  }, [])
  const back = useCallback(() => {
    const previous = trail.current.pop() ?? { route: 'home' as const, overlay: null, scroll: 0 }
    view.current = { ...view.current, route: previous.route, overlay: previous.overlay, revision: view.current.revision + 1 }
    setRoute(previous.route)
    setOverlay(previous.overlay)
    requestAnimationFrame(() => {
      if (view.current.route === previous.route) window.scrollTo(0, previous.scroll)
    })
  }, [])
  const open = useCallback((next: Overlay) => {
    if (view.current.overlay?.kind !== next?.kind || view.current.overlay?.seed !== next?.seed || view.current.overlay?.tourId !== next?.tourId) {
      view.current = { ...view.current, overlay: next, revision: view.current.revision + 1 }
    }
    setOverlay(next)
  }, [])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const handle = import('@capacitor/app').then(({ App }) => App.addListener('backButton', () => {
      if (view.current.overlay) open(null)
      else if (trail.current.length || view.current.route !== 'home') {
        const button = document.querySelector<HTMLButtonElement>('.page:not([hidden] *) .topbar .icon-btn:first-child')
        if (button) button.click()
        else back()
      } else void App.exitApp()
    }))
    return () => { void handle.then(listener => listener.remove()).catch(() => undefined) }
  }, [back, open])

  const setProfile = useCallback((next: Profile) => {
    setProfileState(next)
    write('cr.profile', next)
    if (next.language) {
      setLanguageState(next.language)
      write('cr.language', next.language)
    }
  }, [])

  const toast = useCallback((text: string) => {
    setToastText(text)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastText(null), 3000)
  }, [])

  const clearSession = useCallback(() => {
    setSession(null)
    setProfileState(null)
    setHome(null)
    go('home')
    trail.current = []
    open(null)
    selectBodyRegion()
    selectWorkspacePanel()
    write('cr.profile', null)
  }, [go, open, selectBodyRegion, selectWorkspacePanel])

  const refresh = useCallback(async () => {
    if (!hasSession()) return
    const next = await api.home()
    setHome(next)
    setProfile(next.profile)
    const labels = strings(next.profile.language ?? 'en-IN')
    void syncReminders(next.reminders, Boolean(next.profile.discreet), {
      taken: labels.reminderTaken,
      later: labels.reminderLater,
    }).catch(() => undefined)
  }, [setProfile])

  useEffect(() => {
    onSessionExpired(clearSession)
    api.config().then(setConfig).catch(() => setConfig(null))
    if (hasSession()) refresh().catch(() => undefined)
  }, [clearSession, refresh])

  useEffect(() => {
    document.documentElement.lang = language.split('-')[0]
  }, [language])

  const value = useMemo<AppState>(
    () => ({
      config,
      profile,
      home,
      language,
      t: strings(language),
      route,
      overlay,
      getView,
      selectBodyRegion,
      selectWorkspacePanel,
      setAnatomyView,
      setCycleView,
      toastText,
      setLanguage: (code) => {
        setLanguageState(code)
        write('cr.language', code)
        if (hasSession()) api.updateMe({ language: code }).then(setProfile).catch(() => undefined)
      },
      setProfile,
      refresh,
      go,
      back,
      open,
      close: () => {
        open(null)
        refresh().catch(() => undefined)
      },
      toast,
      signIn: (token, next) => {
        setSession(token)
        setProfile({ ...next, language: next.onboarded ? next.language : language })
        const saved = next.onboarded ? Promise.resolve() : api.updateMe({ language }).then(setProfile)
        saved.catch(() => undefined).finally(() => refresh().catch(() => undefined))
      },
      toggleDiscreet: () => {
        if (!profile) return
        const on = !profile.discreet
        setProfile({ ...profile, discreet: on })
        toast(on ? strings(language).discreetOnToast : strings(language).discreetOffToast)
        api
          .updateMe({ discreet: on })
          .then(setProfile)
          .then(() => refresh())
          .catch(() => setProfile({ ...profile, discreet: !on }))
      },
      signOut: () => {
        clearSession()
        signOutPhone(config?.firebase ?? null)
        toast(strings(language).signedOut)
      },
    }),
    [config, profile, home, language, route, overlay, getView, selectBodyRegion, selectWorkspacePanel, setAnatomyView, setCycleView, go, back, open, toastText, setProfile, refresh, toast, clearSession],
  )
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useApp(): AppState {
  const value = useContext(Context)
  if (!value) throw new Error('useApp outside AppProvider')
  return value
}
