import { Orb } from '../components/Orb'
import { Wordmark } from '../components/Brand'
import { useApp } from '../state'

export function Splash() {
  const { t } = useApp()
  return (
    <div className="page fill" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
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
      <p className="small">{t.splashLoading}</p>
    </div>
  )
}
