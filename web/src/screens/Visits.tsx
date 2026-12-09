import { useState } from 'react'
import { ConfirmChange } from '../components/ConfirmChange'
import { CalendarCheck2, LoaderCircle, Phone, Trash2, Video, Volume2 } from 'lucide-react'
import { PageHead, TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { when } from '../lib/format'
import { specialty } from '../lib/labels'
import { useApp } from '../state'
import { confirmationText, markConfirmation } from '../lib/clinicConfirmation'
import { useVoiceSession } from '../lib/voiceSession'

export function Visits({ onFindDoctor }: { onFindDoctor: () => void }) {
  const { t, home, language, refresh, toast } = useApp()
  const { convo } = useVoiceSession()
  const [selected, setSelected] = useState<string | null>(null)
  const [retrying, setRetrying] = useState<string | null>(null)
  const visits = home?.appointments ?? []
  const cancel = async (id: string) => {
    await api.cancelAppointment(id)
    void refresh().catch(() => undefined)
    toast(t.cancelled)
  }
  const retryClinic = async (id: string) => {
    setRetrying(id)
    try {
      await api.retryClinicCall(id)
      await refresh()
    } catch {
      toast(t.firstTaskRetry)
    } finally {
      setRetrying(null)
    }
  }
  return (
    <div className="page">
      <TopBar />
      <PageHead eyebrow={t.toolVisits} title={t.visitsTitle} />
      <button type="button" className="btn block" onClick={onFindDoctor}>{t.firstTaskDoctor}</button>
      {visits.length === 0 && <p className="body">{t.noVisit}</p>}
      {home?.pending_cards.some(card => card.type === 'appointment') && <p className="notice">{t.visitReviewNeeded}</p>}
      <div className="stack">
        {visits.map((visit) => {
          const stale = visit.status === 'pending_clinic' && !!visit.clinic_started_at &&
            Date.now() - Date.parse(visit.clinic_started_at) > 6 * 60_000
          const pending = visit.status === 'pending_clinic' && !stale
          const failed = visit.status === 'requested' || stale
          const label = pending ? t.clinicCalling : visit.status === 'confirmed' ? t.clinicConfirmed : failed ? t.clinicUnconfirmed : t.visitSavedHere
          return (
          <div key={visit.id} className="card">
            <div className="row">
              <span className="glyph-sm">{visit.mode === 'teleconsult' ? <Video size={18} /> : <CalendarCheck2 size={18} />}</span>
              <div className="grow">
                <div className="strong">{when(visit.slot, language)}</div>
                <div className="small private">{specialty(t, visit.specialty)}</div>
              </div>
              <span className="pill-tag">{visit.mode === 'teleconsult' ? t.videoConsult : t.inPerson}</span>
            </div>
            {!visit.clinic_status && <div className="small private" style={{ marginTop: 12 }}>{visit.facility_name}</div>}
            <span className="pill-tag" role="status" style={{ marginTop: 12 }}>
              {pending && <LoaderCircle size={14} />}{label}
            </span>
            <div className="row" style={{ marginTop: 14 }}>
              {visit.status === 'confirmed' && (
                <button type="button" className="btn soft sm" disabled={convo.phase === 'thinking' || convo.phase === 'speaking'}
                  onClick={() => {
                    if (!convo.announce(confirmationText(visit.slot, language, t.clinicVoiceConfirmed))) return
                    const event = home?.timeline.find(item => item.kind === 'clinic_confirmed' &&
                      (item.visit_id ? item.visit_id === visit.id : item.detail === visit.slot))
                    if (event) markConfirmation('voice', event.id)
                  }}>
                  <Volume2 size={15} /> {t.clinicPlayUpdate}
                </button>
              )}
              {failed && (visit.clinic_attempts ?? 0) < 3 && (
                <button type="button" className="btn soft sm" disabled={retrying === visit.id} onClick={() => void retryClinic(visit.id)}>
                  <Phone size={15} /> {t.clinicRetry}
                </button>
              )}
              {visit.facility_phone && (
                <a className="btn soft sm" href={`tel:${visit.facility_phone.replace(/\s/g, '')}`} style={{ textDecoration: 'none' }}>
                  <Phone size={15} /> {t.call}
                </a>
              )}
              <span className="grow" />
              <button className="btn ghost sm" onClick={() => setSelected(visit.id)}>
                <Trash2 size={15} /> {t.cancelVisit}
              </button>
            </div>
          </div>
          )
        })}
      </div>
      {selected && <ConfirmChange title={t.cancelVisit} onClose={() => setSelected(null)} onConfirm={() => cancel(selected)} />}
    </div>
  )
}
