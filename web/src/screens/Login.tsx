import { ArrowLeft } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Orb } from '../components/Orb'
import { api, ApiError } from '../lib/api'
import { fmt } from '../lib/i18n'
import { haptic } from '../lib/haptics'
import { confirmCode, onAutoVerified, prewarm, sendCode } from '../lib/phoneAuth'
import { listenForCode } from '../lib/smsCode'
import { useApp } from '../state'
import { Capacitor } from '@capacitor/core'

const nativePhone = Capacitor.getPlatform() === 'android'

function OtpInput({ label, value, onChange, onDone }: { label: string; value: string; onChange: (v: string) => void; onDone: () => void }) {
  return (
    <label className="otp">
      {Array.from({ length: 6 }, (_, index) => (
        <span key={index}>{value[index] ?? ''}</span>
      ))}
      <input
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
        onKeyDown={(event) => event.key === 'Enter' && value.length === 6 && onDone()}
      />
    </label>
  )
}

export function Login({ onBack, androidChallenge, reuseSession }: { onBack: () => void; androidChallenge?: string; reuseSession?: boolean }) {
  const { t, config, signIn } = useApp()
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [stage, setStage] = useState<'phone' | 'otp'>('phone')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [errorText, setErrorText] = useState('')
  const [otpMode, setOtpMode] = useState<'demo' | 'firebase' | null>(null)
  const [androidCode, setAndroidCode] = useState<string | null>(null)
  const [useNumber, setUseNumber] = useState(false)
  const firebase = config?.firebase ?? null
  const full = `+91${phone}`
  const verifiedCode = useRef<{ phone: string; code: string; idToken: string } | null>(null)

  const friendly = (error: unknown) => {
    const text = String((error as { code?: string })?.code ?? (error as Error)?.message ?? '')
    if (text.includes('invalid-verification-code') || text.includes('Incorrect')) return t.wrongCode
    if (text.includes('too-many-requests')) return t.tooManyTries
    if (text.includes('invalid-phone-number')) return t.invalidPhone
    if (/session-expired|code-expired|Request a new code/i.test(text)) return t.loginCodeExpired
    return error instanceof ApiError && error.status < 500 ? error.message : t.loginConnectionProblem
  }

  const verifying = useRef(false)

  useEffect(() => {
    if (firebase && (!reuseSession || useNumber)) prewarm(firebase)
  }, [firebase, reuseSession, useNumber])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  const start = async () => {
    if (busy || phone.length !== 10 || (stage === 'otp' && cooldown > 0)) return
    setBusy(true)
    setErrorText('')
    try {
      const settings = config ?? await api.config()
      const numbers = settings.demo_phones ?? []
      const useDemo = !androidChallenge && settings.demo_login !== false &&
        (numbers.includes(full) || (!settings.firebase && numbers.length === 0))
      if (!useDemo && !settings.firebase) {
        setErrorText(t.loginConnectionProblem)
        return
      }
      if (!useDemo && settings.firebase) await sendCode(settings.firebase, full)
      verifiedCode.current = null
      setOtpMode(useDemo ? 'demo' : 'firebase')
      setStage('otp')
      setCode('')
      setCooldown(30)
    } catch (error) {
      haptic.warning()
      setErrorText(friendly(error))
    } finally {
      setBusy(false)
    }
  }

  const verify = async (value = code) => {
    if (verifying.current || value.length !== 6 || !otpMode) return
    setErrorText('')
    verifying.current = true
    setBusy(true)
    try {
      let session
      if (otpMode === 'demo') {
        session = await api.demoLogin(full, value)
      } else {
        const cached = verifiedCode.current
        const idToken = cached?.phone === full && cached.code === value ? cached.idToken : await confirmCode(value)
        verifiedCode.current = { phone: full, code: value, idToken }
        if (androidChallenge) {
          const { code: returnCode } = await api.authorizeAndroidLogin(idToken, androidChallenge)
          setAndroidCode(returnCode)
          verifiedCode.current = null
          haptic.success()
          return
        }
        session = await api.firebaseLogin(idToken)
      }
      verifiedCode.current = null
      haptic.success()
      signIn(session.token, session.user)
    } catch (error) {
      haptic.warning()
      const message = friendly(error)
      if (message === t.wrongCode || message === t.loginCodeExpired || (error instanceof ApiError && error.status === 401)) {
        setCode('')
        verifiedCode.current = null
      }
      setErrorText(message)
    } finally {
      verifying.current = false
      setBusy(false)
    }
  }

  const enter = (value: string) => {
    setCode(value)
    if (value.length === 6) void verify(value)
  }

  useEffect(() => {
    if (stage !== 'otp' || otpMode !== 'firebase' || androidChallenge) return
    return onAutoVerified(async (idToken) => {
      if (verifying.current) return
      verifying.current = true
      setBusy(true)
      setErrorText('')
      try {
        const session = await api.firebaseLogin(idToken)
        haptic.success()
        signIn(session.token, session.user)
      } catch (error) {
        setErrorText(friendly(error))
      } finally {
        verifying.current = false
        setBusy(false)
      }
    })
  }, [stage, otpMode, androidChallenge])

  useEffect(() => {
    if (stage !== 'otp' || otpMode !== 'firebase' || androidCode || nativePhone) return
    return listenForCode((found) => {
      const value = found.slice(0, 6)
      setCode(value)
      void verify(value)
    })
  }, [stage, otpMode, androidCode])

  const changeNumber = () => {
    verifiedCode.current = null
    setOtpMode(null)
    setCode('')
    setStage('phone')
    setErrorText('')
  }

  if (androidCode) return (
    <div className="page fill">
      <div className="head">
        <Orb size={88} />
        <p className="body">{t.androidLoginReady}</p>
      </div>
      <div className="spacer" />
      <div className="sticky-cta">
        <a className="btn block" href={`intent://login?code=${encodeURIComponent(androidCode)}#Intent;scheme=sakhirelay;package=com.carerelay.app;end`}>
          {t.androidLoginReturn}
        </a>
      </div>
    </div>
  )

  if (androidChallenge && reuseSession && !useNumber) return (
    <div className="page fill">
      <div className="topbar">
        <button className="icon-btn" onClick={onBack} disabled={busy} aria-label={t.back}><ArrowLeft size={22} /></button>
      </div>
      <div className="head">
        <Orb size={88} />
        <p className="body">{t.androidLoginSession}</p>
      </div>
      {errorText && <p className="notice" role="alert">{errorText}</p>}
      <div className="spacer" />
      <div className="sticky-cta">
        <button className="btn block" disabled={busy} onClick={async () => {
          setBusy(true)
          setErrorText('')
          try {
            const { code } = await api.authorizeAndroidSession(androidChallenge)
            setAndroidCode(code)
          } catch (error) {
            setErrorText(friendly(error))
          } finally {
            setBusy(false)
          }
        }}>{busy ? <span className="spinner" /> : t.androidLoginContinue}</button>
        <button className="btn ghost block" disabled={busy} onClick={() => { setUseNumber(true); setErrorText('') }}>{t.androidLoginOtherNumber}</button>
      </div>
    </div>
  )

  return (
    <div className="page fill">
      <div className="topbar">
        <button className="icon-btn" disabled={busy} onClick={stage === 'otp' ? changeNumber : onBack} aria-label={t.back}>
          <ArrowLeft size={22} />
        </button>
      </div>
      <div className="head">
        <div className="orb-hide-desktop">
          <Orb size={88} />
        </div>
        <div className="display">{stage === 'phone' ? t.loginTitle : t.codeTitle}</div>
        <p className="body">{stage === 'phone' ? t.loginBody : fmt(t.codeSent, { phone: `+91 ${phone}` })}</p>
      </div>
      {stage === 'phone' ? (
        <div className="field">
          <label htmlFor="login-phone">{t.mobileNumber}</label>
          <span className="body strong">+91</span>
          <input
            id="login-phone"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="98765 43210"
            value={phone}
            autoFocus
            onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))}
            onKeyDown={(event) => event.key === 'Enter' && phone.length === 10 && start()}
          />
        </div>
      ) : (
        <OtpInput label={t.codeTitle} value={code} onChange={enter} onDone={() => verify()} />
      )}
      {errorText && <p className="notice" role="alert">{errorText}</p>}
      <div className="spacer" />
      <div className="sticky-cta">
        <button
          className="btn block"
          disabled={busy || (stage === 'phone' ? phone.length !== 10 : code.length !== 6)}
          onClick={stage === 'phone' ? start : () => verify()}
        >
          {busy ? <span className="spinner" /> : stage === 'phone' ? t.sendCode : t.verify}
        </button>
        {stage === 'otp' && (
          <>
            <button type="button" className="btn ghost block" disabled={busy || cooldown > 0} onClick={() => void start()}>
              {cooldown ? fmt(t.resendWait, { n: cooldown }) : t.resendCode}
            </button>
            <button className="btn ghost block" disabled={busy} onClick={changeNumber}>
              {t.changeNumber}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
