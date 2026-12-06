import { ArrowLeft } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Orb } from '../components/Orb'
import { api, ApiError } from '../lib/api'
import { fmt } from '../lib/i18n'
import { haptic } from '../lib/haptics'
import { confirmCode, prewarm, sendCode } from '../lib/phoneAuth'
import { listenForCode } from '../lib/smsCode'
import { useApp } from '../state'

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

export function Login({ onBack }: { onBack: () => void }) {
  const { t, config, signIn } = useApp()
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [stage, setStage] = useState<'phone' | 'otp'>('phone')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [errorText, setErrorText] = useState('')
  const firebase = config?.firebase ?? null
  const demoNumbers = config?.demo_phones ?? []
  const full = `+91${phone}`
  const demo = config?.demo_login !== false && (demoNumbers.includes(full) || (!firebase && demoNumbers.length === 0))

  const friendly = (error: unknown) => {
    const text = String((error as { code?: string })?.code ?? (error as Error)?.message ?? '')
    if (text.includes('invalid-verification-code') || text.includes('Incorrect')) return t.wrongCode
    if (text.includes('too-many-requests')) return t.tooManyTries
    if (text.includes('invalid-phone-number')) return t.invalidPhone
    return error instanceof ApiError ? error.message : t.networkProblem
  }

  const verifying = useRef(false)

  useEffect(() => {
    if (firebase) prewarm(firebase)
  }, [firebase])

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
      if (!demo && firebase) await sendCode(firebase, full)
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
    if (verifying.current || value.length !== 6) return
    setErrorText('')
    verifying.current = true
    setBusy(true)
    try {
      const session = demo ? await api.demoLogin(full, value) : await api.firebaseLogin(await confirmCode(value))
      haptic.success()
      signIn(session.token, session.user)
    } catch (error) {
      haptic.warning()
      setCode('')
      setErrorText(friendly(error))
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
    if (stage !== 'otp' || demo) return
    return listenForCode((found) => {
      const value = found.slice(0, 6)
      setCode(value)
      void verify(value)
    })
  }, [stage, demo])

  return (
    <div className="page fill">
      <div className="topbar">
        <button className="icon-btn" onClick={stage === 'otp' ? () => setStage('phone') : onBack} aria-label={t.back}>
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
            <button className="btn ghost block" disabled={busy} onClick={() => { setStage('phone'); setErrorText('') }}>
              {t.changeNumber}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
