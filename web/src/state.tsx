import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, hasSession, onSessionExpired, setSession } from './lib/api'
import { strings, type Strings } from './lib/i18n'
import { syncReminders } from './lib/notify'
import { signOutPhone } from './lib/phoneAuth'
import { read, write } from './lib/storage'
import type { AppConfig, Home, Profile } from './lib/types'

export type Route = 'home' | 'visits' | 'reminders' | 'cycle' | 'care' | 'clinics' | 'profile'
export type Overlay = { kind: 'voice' | 'chat'; seed?: string } | null

interface AppState {
  config: AppConfig | null
  profile: Profile | null
  home: Home | null
  language: string
  t: Strings
  route: Route
  overlay: Overlay
  toastText: string | null
  setLanguage: (code: string) => void
  setProfile: (profile: Profile) => void
  refresh: () => Promise<void>
  go: (route: Route) => void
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
  const [route, setRoute] = useState<Route>('home')
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [toastText, setToastText] = useState<string | null>(null)
  const toastTimer = useRef(0)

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
    setRoute('home')
    setOverlay(null)
    write('cr.profile', null)
  }, [])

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
      toastText,
      setLanguage: (code) => {
        setLanguageState(code)
        write('cr.language', code)
        if (hasSession()) api.updateMe({ language: code }).then(setProfile).catch(() => undefined)
      },
      setProfile,
      refresh,
      go: (next) => {
        setRoute(next)
        window.scrollTo(0, 0)
      },
      open: setOverlay,
      close: () => {
        setOverlay(null)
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
    [config, profile, home, language, route, overlay, toastText, setProfile, refresh, toast, clearSession],
  )
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useApp(): AppState {
  const value = useContext(Context)
  if (!value) throw new Error('useApp outside AppProvider')
  return value
}
