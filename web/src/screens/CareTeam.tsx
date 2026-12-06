import { HeartHandshake, MapPinned } from 'lucide-react'
import { PageHead, TopBar } from '../components/TopBar'
import { ago, when } from '../lib/format'
import { eventTitle, readable, specialty } from '../lib/labels'
import { useApp } from '../state'

export function CareTeam() {
  const { t, home, language, profile, open } = useApp()
  const active = home?.care.in_progress ?? 0
  const awaiting = (home?.care.open_requests ?? 0) - active
  const discreet = Boolean(profile?.discreet)
  return (
    <div className="page">
      <TopBar />
      <PageHead eyebrow={t.toolCareTeam} title={t.careTeamTitle} />
      <div className="card meadow row">
        <span className="glyph-sm" style={{ background: '#fff' }}>
          <HeartHandshake size={18} />
        </span>
        <div className="grow">
          <div className="strong">
            {home?.care.open_requests ?? 0} {t.openRequests} · {home?.care.in_progress ?? 0} {t.inProgress}
          </div>
          <div className="small">{active > 0 ? t.careWorkingNext : awaiting > 0 ? t.careWaitingNext : t.careNone}</div>
          {!discreet && Boolean(home?.care.coordinators?.length) && <div className="small">{t.careOwner} · {home?.care.coordinators?.join(', ')}</div>}
        </div>
      </div>
      <button className="btn soft block" style={{ marginTop: 12 }} onClick={() => open({ kind: 'voice', seed: t.suggest6 })}>
        {t.suggest6}
      </button>
      {home && home.care.referrals.length > 0 && (
        <div className="section">
          <div className="eyebrow" style={{ marginBottom: 10 }}>{t.referrals}</div>
          <div className="card" style={{ padding: '4px 18px' }}>
            {home.care.referrals.map((referral) => (
              <div key={referral.id} className="list-row">
                <span className="glyph-sm">
                  <MapPinned size={18} />
                </span>
                <div className="grow">
                  <div className="strong">{referral.facility_name}</div>
                  <div className="small">{specialty(t, referral.specialty)}</div>
                </div>
                <span className="pill-tag">{t.statusSent}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="section">
        <div className="eyebrow" style={{ marginBottom: 10 }}>{t.updates}</div>
        <div className="card" style={{ padding: '4px 18px' }}>
          {home?.timeline.length ? (
            home.timeline.map((event) => (
              <div key={event.id} className="list-row">
                <span className="dot" />
                <div className="grow">
                  <div className="strong" style={{ fontSize: 14 }}>{eventTitle(t, event.title)}</div>
                  {!discreet && event.detail && <div className="small">{readable(event.detail, (iso) => when(iso, language))}</div>}
                </div>
                <span className="tiny">{ago(event.created_at, language)}</span>
              </div>
            ))
          ) : (
            <div className="empty">{t.noUpdates}</div>
          )}
        </div>
      </div>
    </div>
  )
}
