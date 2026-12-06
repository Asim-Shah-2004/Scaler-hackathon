import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../state'
import { haptic } from './haptics'
import type { Profile, UiAction } from './types'
import { useConversation } from './useConversation'

type Conversation = ReturnType<typeof useConversation>

interface Session {
  convo: Conversation
  active: boolean
  begin: () => void
  end: () => void
  onUi: (action: UiAction) => void
}

const Context = createContext<Session | null>(null)

export function VoiceSessionProvider({ children, onUi }: { children: ReactNode; onUi: (action: UiAction) => void }) {
  const { t, language, profile, setProfile, getView, refresh, config } = useApp()
  const [active, setActive] = useState(false)
  const endAfterReply = useRef(false)
  const onProfile = useCallback(
    (patch: Partial<Profile>) => profile && setProfile({ ...profile, ...patch }),
    [profile, setProfile],
  )
  const handleUi = useCallback(
    (action: UiAction) => {
      haptic.press()
      if (action.type === 'end_conversation') endAfterReply.current = true
      onUi(action)
    },
    [onUi],
  )
  const convo = useConversation({ language, t, speak: true, preloadFillers: active, realtime: config?.voice.realtime, onProfile, onUi: handleUi, getView })
  const clear = convo.reset

  const end = useCallback(() => {
    endAfterReply.current = false
    clear()
    setActive(false)
  }, [clear])

  const saved = convo.items.filter((item) => item.kind === 'card').length
  useEffect(() => {
    if (saved) refresh().catch(() => undefined)
  }, [saved, refresh])

  useEffect(() => {
    if (endAfterReply.current && convo.phase === 'idle') end()
    if (active && convo.phase === 'listening') haptic.tap()
  }, [convo.phase, end, active])

  const value = useMemo<Session>(
    () => ({ convo, active, begin: () => setActive(true), end, onUi }),
    [convo, active, end, onUi],
  )
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useVoiceSession(): Session {
  const value = useContext(Context)
  if (!value) throw new Error('useVoiceSession outside VoiceSessionProvider')
  return value
}
