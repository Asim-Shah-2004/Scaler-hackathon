import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, hasSession, onSessionExpired, setSession } from './lib/api'
import { strings, type Strings } from './lib/i18n'
import { syncReminders } from './lib/notify'
import { signOutPhone } from './lib/phoneAuth'
import { read, write } from './lib/storage'
import type { AppConfig, Home, Profile } from './lib/types'

interface AppState {
  config: AppConfig | null
  profile: Profile | null
  home: Home | null
  language: string
  t: Strings
  talkOpen: boolean
  talkSeed: string | null
  toastText: string | null
  setLanguage: (code: string) => void
  setProfile: (profile: Profile) => void
  refresh: () => Promise<void>
  openTalk: (seed?: string) => void
  closeTalk: () => void
  toast: (text: string) => void
  signIn: (token: string, profile: Profile) => void
  signOut: () => Promise<void>
}

const Context = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [profile, setProfileState] = useState<Profile | null>(read<Profile | null>('cr.profile', null))
  const [home, setHome] = useState<Home | null>(null)
  const [language, setLanguageState] = useState(read('cr.language', 'hi-IN'))
  const [talkOpen, setTalkOpen] = useState(false)
  const [talkSeed, setTalkSeed] = useState<string | null>(null)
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
    toastTimer.current = window.setTimeout(() => setToastText(null), 3200)
  }, [])

  const clearSession = useCallback(() => {
    setSession(null)
    setProfileState(null)
    setHome(null)
    write('cr.profile', null)
  }, [])

  const refresh = useCallback(async () => {
    if (!hasSession()) return
    const next = await api.home()
    setHome(next)
    setProfile(next.profile)
    void syncReminders(next.reminders, Boolean(next.profile.discreet)).catch(() => undefined)
  }, [setProfile])

  useEffect(() => {
    onSessionExpired(clearSession)
    api.config().then(setConfig).catch(() => setConfig(null))
    if (hasSession()) refresh().catch(() => undefined)
  }, [clearSession, refresh])

  const value = useMemo<AppState>(
    () => ({
      config,
      profile,
      home,
      language,
      t: strings(language),
      talkOpen,
      talkSeed,
      toastText,
      setLanguage: (code) => {
        setLanguageState(code)
        write('cr.language', code)
        if (hasSession()) api.updateMe({ language: code }).then(setProfile).catch(() => undefined)
      },
      setProfile,
      refresh,
      openTalk: (seed) => {
        setTalkSeed(seed ?? null)
        setTalkOpen(true)
      },
      closeTalk: () => {
        setTalkOpen(false)
        setTalkSeed(null)
        refresh().catch(() => undefined)
      },
      toast,
      signIn: (token, next) => {
        setSession(token)
        setProfile({ ...next, language: next.onboarded ? next.language : language })
        if (!next.onboarded) api.updateMe({ language }).catch(() => undefined)
        refresh().catch(() => undefined)
      },
      signOut: async () => {
        await signOutPhone(config?.firebase ?? null).catch(() => undefined)
        clearSession()
      },
    }),
    [config, profile, home, language, talkOpen, talkSeed, toastText, setProfile, refresh, toast, clearSession],
  )
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useApp(): AppState {
  const value = useContext(Context)
  if (!value) throw new Error('useApp outside AppProvider')
  return value
}
