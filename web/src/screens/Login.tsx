import { ArrowLeft, ShieldCheck, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { api, ApiError } from '../lib/api'
import { confirmCode, friendlyAuthError, sendCode } from '../lib/phoneAuth'
import { useApp } from '../state'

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
  const demoNumbers = config?.demo_phones ?? []
  const full = `+91${phone}`
  const demo = config?.demo_login !== false && (demoNumbers.includes(full) || (!firebase && demoNumbers.length === 0))

  const start = async () => {
    setBusy(true)
    try {
      if (!demo && firebase) await sendCode(firebase, full)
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
      const session = demo ? await api.demoLogin(full, code) : await api.firebaseLogin(await confirmCode(code))
      signIn(session.token, session.user)
    } catch (error) {
      toast(error instanceof ApiError ? error.message : friendlyAuthError(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="screen gradient-top" style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', paddingBottom: 0 }}>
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
        {stage === 'phone' && demoNumbers.length > 0 && (
          <div className="col" style={{ gap: 8 }}>
            {demoNumbers.map((number) => (
              <button key={number} className="box tap" style={{ textAlign: 'left' }} onClick={() => setPhone(number.slice(3))}>
                <div className="tiny muted">{number.endsWith('1') ? 'Demo coordinator' : 'Demo patient'} · no SMS</div>
                <div style={{ fontWeight: 700 }}>
                  {number} · code {config?.demo_login ? '123456' : ''}
                </div>
              </button>
            ))}
          </div>
        )}
        {stage === 'phone' && !firebase && demoNumbers.length === 0 && config?.demo_login && (
          <div className="box butter small">
            {t.demoHint}: <b>123456</b> · any 10-digit number. Coordinator: 90000 00001
          </div>
        )}
        {stage === 'otp' && demo && (
          <div className="box butter small">
            {t.demoHint}: <b>123456</b>
          </div>
        )}
      </div>
      <div className="sticky-cta">
      <button
        className="pill block accent"
        disabled={busy || (stage === 'phone' ? phone.length !== 10 : code.length !== 6)}
        onClick={stage === 'phone' ? start : verify}
      >
        {busy ? <span className="spinner" /> : stage === 'phone' ? t.sendCode : t.verify}
      </button>
      </div>
    </div>
  )
}
