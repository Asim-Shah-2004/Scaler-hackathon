import { ArrowLeft, ShieldCheck, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { api, ApiError } from '../lib/api'
import { confirmCode, friendlyAuthError, sendCode } from '../lib/phoneAuth'
import { useApp } from '../state'

const TEST_NUMBER = '9999999999'

function OtpInput({ value, onChange, onDone }: { value: string; onChange: (value: string) => void; onDone: () => void }) {
  return (
    <label className="otp">
      {Array.from({ length: 6 }, (_, index) => (
        <span key={index} className={index === value.length ? 'active' : ''}>
          {value[index] ?? ''}
        </span>
      ))}
      <input
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        aria-label="One-time code"
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
        onKeyDown={(event) => event.key === 'Enter' && value.length === 6 && onDone()}
      />
    </label>
  )
}

export function Login({ onBack }: { onBack: () => void }) {
  const { t, config, signIn, toast } = useApp()
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [stage, setStage] = useState<'phone' | 'otp'>('phone')
  const [busy, setBusy] = useState(false)
  const firebase = config?.firebase ?? null
  const demo = !firebase && config?.demo_login !== false
  const full = `+91${phone}`

  const start = async () => {
    setBusy(true)
    try {
      if (firebase) await sendCode(firebase, full)
      setStage('otp')
      setCode('')
    } catch (error) {
      toast(friendlyAuthError(error))
    } finally {
      setBusy(false)
    }
  }

  const verify = async () => {
    setBusy(true)
    try {
      const session = firebase ? await api.firebaseLogin(await confirmCode(code)) : await api.demoLogin(full, code)
      signIn(session.token, session.user)
    } catch (error) {
      toast(error instanceof ApiError ? error.message : friendlyAuthError(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="screen gradient-top" style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <button className="round-btn" onClick={stage === 'otp' ? () => setStage('phone') : onBack} aria-label="Back">
        <ArrowLeft size={20} />
      </button>
      <div className="col grow" style={{ marginTop: 26, gap: 14 }}>
        <div className="disc lg">{stage === 'phone' ? <Smartphone size={22} /> : <ShieldCheck size={22} />}</div>
        <div className="h1">{stage === 'phone' ? t.phoneTitle : t.otpTitle}</div>
        <p className="muted">{stage === 'phone' ? t.phoneBody : `${t.otpSent} +91 ${phone}`}</p>
        {stage === 'phone' ? (
          <label className="field">
            <span className="muted">+91</span>
            <input
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="98765 43210"
              value={phone}
              autoFocus
              onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))}
              onKeyDown={(event) => event.key === 'Enter' && phone.length === 10 && start()}
            />
          </label>
        ) : (
          <OtpInput value={code} onChange={setCode} onDone={verify} />
        )}
        {stage === 'phone' && firebase && (
          <button className="box" style={{ textAlign: 'left' }} onClick={() => setPhone(TEST_NUMBER)}>
            <div className="tiny muted">{t.testHint}</div>
            <div style={{ fontWeight: 700 }}>+91 99999 99999 · code 123456</div>
          </button>
        )}
        {demo && (
          <div className="box butter small">
            {t.demoHint}: <b>{config?.demo_login ? '123456' : ''}</b> · any 10-digit number. Coordinator demo: 90000 00001
          </div>
        )}
      </div>
      <button
        className="pill block accent"
        disabled={busy || (stage === 'phone' ? phone.length !== 10 : code.length !== 6)}
        onClick={stage === 'phone' ? start : verify}
      >
        {busy ? <span className="spinner" /> : stage === 'phone' ? t.sendCode : t.verify}
      </button>
    </div>
  )
}
