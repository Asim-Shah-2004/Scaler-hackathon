import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Orb } from '../components/Orb'
import { api, ApiError } from '../lib/api'
import { fmt } from '../lib/i18n'
import { confirmCode, sendCode } from '../lib/phoneAuth'
import { useApp } from '../state'

function OtpInput({ value, onChange, onDone }: { value: string; onChange: (v: string) => void; onDone: () => void }) {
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

  const friendly = (error: unknown) => {
    const text = String((error as { code?: string })?.code ?? (error as Error)?.message ?? '')
    if (text.includes('invalid-verification-code') || text.includes('Incorrect')) return t.wrongCode
    if (text.includes('too-many-requests')) return t.tooManyTries
    if (text.includes('invalid-phone-number')) return t.invalidPhone
    return error instanceof ApiError ? error.message : t.networkProblem
  }

  const start = async () => {
    setBusy(true)
    try {
      if (!demo && firebase) await sendCode(firebase, full)
      setStage('otp')
      setCode('')
    } catch (error) {
      toast(friendly(error))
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
      toast(friendly(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page fill">
      <button className="icon-btn" onClick={stage === 'otp' ? () => setStage('phone') : onBack} aria-label={t.back}>
        <ArrowLeft size={22} />
      </button>
      <div style={{ marginTop: 12 }} className="orb-hide-desktop">
        <Orb size={96} />
      </div>
      <div className="eyebrow" style={{ marginTop: 18 }}>
        {t.loginEyebrow}
      </div>
      <div className="display" style={{ marginTop: 6 }}>
        {stage === 'phone' ? t.loginTitle : t.codeTitle}
      </div>
      <p className="body" style={{ marginTop: 10, marginBottom: 24 }}>
        {stage === 'phone' ? t.loginBody : fmt(t.codeSent, { phone: `+91 ${phone}` })}
      </p>
      {stage === 'phone' ? (
        <div className="field">
          <label>{t.mobileNumber}</label>
          <span className="body strong">+91</span>
          <input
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
        <OtpInput value={code} onChange={setCode} onDone={verify} />
      )}
      {stage === 'phone' && demoNumbers.length > 0 && (
        <div className="stack" style={{ gap: 8, marginTop: 18 }}>
          {demoNumbers.map((number) => (
            <button key={number} className="card tap row" style={{ padding: '12px 16px' }} onClick={() => setPhone(number.slice(3))}>
              <div className="grow">
                <div className="tiny">
                  {number.endsWith('1') ? t.demoCoordinator : t.demoPatient} · {t.noSms}
                </div>
                <div className="strong">{number} · 123456</div>
              </div>
            </button>
          ))}
        </div>
      )}
      {(stage === 'otp' ? demo : !firebase && demoNumbers.length === 0) && (
        <p className="small" style={{ marginTop: 16 }}>
          {t.demoCode}: <b>123456</b>
          {stage === 'phone' ? ` · ${t.anyNumber}` : ''}
        </p>
      )}
      <div className="spacer" />
      <div className="sticky-cta">
        <button
          className="btn block"
          disabled={busy || (stage === 'phone' ? phone.length !== 10 : code.length !== 6)}
          onClick={stage === 'phone' ? start : verify}
        >
          {busy ? <span className="spinner" /> : stage === 'phone' ? t.sendCode : t.verify}
        </button>
        {stage === 'otp' && (
          <button className="btn ghost block" onClick={() => setStage('phone')}>
            {t.changeNumber}
          </button>
        )}
      </div>
    </div>
  )
}
