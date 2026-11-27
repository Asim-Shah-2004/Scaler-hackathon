import { useEffect, useState } from 'react'
import { hasSession } from './lib/api'
import { read, write } from './lib/storage'
import { TabBar, type Tab } from './components/TabBar'
import { api } from './lib/api'
import { Care } from './screens/Care'
import { Coordinator } from './screens/Coordinator'
import { Cycle } from './screens/Cycle'
import { Home } from './screens/Home'
import { Login } from './screens/Login'
import { Me } from './screens/Me'
import { Onboarding } from './screens/Onboarding'
import { Talk } from './screens/Talk'
import { useApp } from './state'

function Hidden({ onReveal }: { onReveal: () => void }) {
  return (
    <div className="screen" onDoubleClick={onReveal}>
      <div className="h1">Notes</div>
      <div className="box col" style={{ marginTop: 16 }}>
        {['Milk, bread, tomatoes', 'Pay electricity bill', 'School meeting Friday'].map((line) => (
          <div key={line} className="list-item">
            {line}
          </div>
        ))}
      </div>
      <p className="tiny muted" style={{ marginTop: 16 }}>
        Double-tap to return
      </p>
    </div>
  )
}

function PatientApp() {
  const { talkOpen, openTalk, profile, setProfile } = useApp()
  const [tab, setTab] = useState<Tab>('home')
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    if (profile && !profile.onboarded) {
      openTalk()
      api.updateMe({ onboarded: true }).then(setProfile).catch(() => undefined)
    }
  }, [profile, openTalk, setProfile])

  if (hidden) return <Hidden onReveal={() => setHidden(false)} />
  return (
    <>
      {tab === 'home' && <Home onHide={() => setHidden(true)} />}
      {tab === 'care' && <Care />}
      {tab === 'cycle' && <Cycle />}
      {tab === 'me' && <Me />}
      <TabBar tab={tab} onTab={setTab} />
      {talkOpen && <Talk />}
    </>
  )
}

export function App() {
  const { profile, toastText } = useApp()
  const [introDone, setIntroDone] = useState(read('cr.intro', false))
  const [atLogin, setAtLogin] = useState(false)
  const signedIn = Boolean(profile) && hasSession()

  let body
  if (signedIn) body = profile?.role === 'coordinator' ? <Coordinator /> : <PatientApp />
  else if (!introDone && !atLogin)
    body = (
      <Onboarding
        onDone={() => {
          write('cr.intro', true)
          setIntroDone(true)
          setAtLogin(true)
        }}
      />
    )
  else
    body = (
      <Login
        onBack={() => {
          setAtLogin(false)
          setIntroDone(false)
        }}
      />
    )

  return (
    <div className="shell">
      {body}
      {toastText && <div className="toast">{toastText}</div>}
    </div>
  )
}
