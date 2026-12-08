import { ArrowLeft } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { Orb } from '../components/Orb'
import { api, ApiError, hostedAppUrl } from '../lib/api'
import { read, write } from '../lib/storage'
import { useApp } from '../state'

const KEY = 'cr.androidSignIn'
const VALID_CODE = /^[A-Za-z0-9_-]{43}$/
type PendingLogin = { verifier: string; expires: number }
export const androidLogin = Capacitor.getPlatform() === 'android'

function activeLogin() {
  const pending = read<PendingLogin | null>(KEY, null)
  return pending && pending.expires > Date.now() && VALID_CODE.test(pending.verifier) ? pending : null
}

function returnedCode(raw: string) {
  // Android WebView can expose the authority of this custom scheme as part of its pathname.
  return raw.match(/^sakhirelay:\/\/login\/?\?code=([A-Za-z0-9_-]{43})$/)?.[1] ?? null
}

export function useAndroidLogin(signedIn: boolean) {
  const { signIn } = useApp()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'expired' | 'connection' | null>(null)
  const codeRef = useRef<string | null>(null)
  const running = useRef(false)
  const signInRef = useRef(signIn)
  signInRef.current = signIn

  const redeem = useCallback(async (code: string) => {
    const pending = activeLogin()
    if (running.current || !pending) return
    running.current = true
    codeRef.current = code
    setBusy(true)
    setError(null)
    try {
      const session = await api.redeemAndroidLogin(code, pending.verifier)
      write(KEY, null)
      codeRef.current = null
      signInRef.current(session.token, session.user)
    } catch (error) {
      const expired = error instanceof ApiError && error.status === 401
      if (expired) {
        write(KEY, null)
        codeRef.current = null
      }
      setError(expired ? 'expired' : 'connection')
    } finally {
      running.current = false
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    if (!androidLogin || signedIn) return
    let disposed = false
    const receive = ({ url }: { url: string }) => {
      const code = returnedCode(url)
      if (code && !disposed) void redeem(code)
    }
    const listener = App.addListener('appUrlOpen', receive)
    void App.getLaunchUrl().then(event => { if (event) receive(event) }).catch(() => undefined)
    return () => {
      disposed = true
      void listener.then(handle => handle.remove())
    }
  }, [redeem, signedIn])

  const begin = async () => {
    if (running.current) return
    const retryCode = codeRef.current
    if (retryCode && activeLogin()) {
      await redeem(retryCode)
      return
    }
    running.current = true
    setBusy(true)
    setError(null)
    try {
      const bytes = crypto.getRandomValues(new Uint8Array(32))
      const verifier = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
      const url = hostedAppUrl()
      if (url.protocol !== 'https:') throw new Error('Secure sign-in URL required')
      url.hash = 'android-sign-in=' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
      write(KEY, { verifier, expires: Date.now() + 600_000 })
      await Browser.open({ url: url.href })
    } catch {
      setError('connection')
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return { begin, busy, error }
}

export function AndroidLogin({ flow, onBack }: { flow: ReturnType<typeof useAndroidLogin>; onBack: () => void }) {
  const { t } = useApp()
  return (
    <div className="page fill">
      <div className="topbar">
        <button className="icon-btn" disabled={flow.busy} onClick={onBack} aria-label={t.back}><ArrowLeft size={22} /></button>
      </div>
      <div className="head">
        <Orb size={88} />
        <div className="display">{t.loginTitle}</div>
        <p className="body">{t.androidLoginBody}</p>
      </div>
      {flow.error && <p className="notice" role="alert">{flow.error === 'expired' ? t.loginCodeExpired : t.loginConnectionProblem}</p>}
      <div className="spacer" />
      <div className="sticky-cta">
        <button className="btn block" onClick={() => void flow.begin()} disabled={flow.busy}>
          {flow.busy ? <span className="spinner" /> : t.androidLoginContinue}
        </button>
      </div>
    </div>
  )
}
