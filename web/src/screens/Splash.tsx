import { Building2, Cross, HeartPulse } from 'lucide-react'
import { Orb } from '../components/Orb'
import { Wordmark } from '../components/Brand'
import { useApp } from '../state'

export function Splash() {
  const { t } = useApp()
  return (
    <div className="page fill launch-care">
      <div className="launch-rings" aria-hidden />
      <div className="launch-buildings" aria-hidden>
        <Building2 /><div><Cross /><Building2 /></div><HeartPulse />
      </div>
      <div className="spacer" />
      <div className="orb-stage">
        <Orb size={170} />
      </div>
      <div style={{ marginTop: 30, transform: 'scale(1.35)' }}>
        <Wordmark />
      </div>
      <p className="body" style={{ marginTop: 14 }}>
        {t.splashTagline}
      </p>
      <div className="spacer" />
      <p className="small" role="status">{t.splashLoading}</p>
    </div>
  )
}
