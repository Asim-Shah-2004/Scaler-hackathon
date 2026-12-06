import { useState } from 'react'
import { ConfirmChange } from '../components/ConfirmChange'
import { CalendarCheck2, Phone, Trash2, Video } from 'lucide-react'
import { PageHead, TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { when } from '../lib/format'
import { specialty } from '../lib/labels'
import { useApp } from '../state'

export function Visits({ onFindDoctor }: { onFindDoctor: () => void }) {
  const { t, home, language, refresh, toast } = useApp()
  const [selected, setSelected] = useState<string | null>(null)
  const visits = home?.appointments ?? []
  const cancel = async (id: string) => {
    await api.cancelAppointment(id)
    void refresh().catch(() => undefined)
    toast(t.cancelled)
  }
  return (
    <div className="page">
      <TopBar />
      <PageHead eyebrow={t.toolVisits} title={t.visitsTitle} />
      <button type="button" className="btn block" onClick={onFindDoctor}>{t.firstTaskDoctor}</button>
      {visits.length === 0 && <p className="body">{t.noVisit}</p>}
      {home?.pending_cards.some(card => card.type === 'appointment') && <p className="notice">{t.visitReviewNeeded}</p>}
      <div className="stack">
        {visits.map((visit) => (
          <div key={visit.id} className="card">
            <div className="row">
              <span className="glyph-sm">{visit.mode === 'teleconsult' ? <Video size={18} /> : <CalendarCheck2 size={18} />}</span>
              <div className="grow">
                <div className="strong">{when(visit.slot, language)}</div>
                <div className="small private">{specialty(t, visit.specialty)}</div>
              </div>
              <span className="pill-tag">{visit.mode === 'teleconsult' ? t.videoConsult : t.inPerson}</span>
            </div>
            <div className="small private" style={{ marginTop: 12 }}>{visit.facility_name}</div>
            <small>{t.visitSavedHere}</small>
            <div className="row" style={{ marginTop: 14 }}>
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
        ))}
      </div>
      {selected && <ConfirmChange title={t.cancelVisit} onClose={() => setSelected(null)} onConfirm={() => cancel(selected)} />}
    </div>
  )
}
