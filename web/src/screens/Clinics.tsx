import { Building2, Phone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PageHead, TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { fmt } from '../lib/i18n'
import { specialty } from '../lib/labels'
import type { Facility } from '../lib/types'
import { useApp } from '../state'

const FILTERS = ['gynaecology', 'endocrinology', 'obstetrics', 'fertility', 'mental_health', 'nutrition']

export function Clinics({ onFindDoctor }: { onFindDoctor: () => void }) {
  const { t, home, open } = useApp()
  const [filter, setFilter] = useState('gynaecology')
  const [clinics, setClinics] = useState<Facility[]>([])

  useEffect(() => {
    api.facilities(filter).then(setClinics).catch(() => setClinics([]))
  }, [filter, home?.profile.city, home?.profile.lat])

  return (
    <div className="page">
      <TopBar />
      <PageHead eyebrow={t.toolClinics} title={t.clinicsTitle} />
      <button type="button" className="btn block" onClick={onFindDoctor}>{t.firstTaskDoctor}</button>
      <div className="chips scroll">
        {FILTERS.map((key) => (
          <button key={key} className={`chip ${key === filter ? 'on' : ''}`} onClick={() => setFilter(key)} aria-pressed={key === filter}>
            {specialty(t, key)}
          </button>
        ))}
      </div>
      <div className="stack" style={{ marginTop: 16 }}>
        {clinics.map((clinic) => (
          <div key={clinic.id} className="card">
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <span className="glyph-sm">
                <Building2 size={18} />
              </span>
              <div className="grow">
                <div className="strong">{clinic.name}</div>
                <div className="small">
                  {(clinic.distance_km ?? 0) < 1 ? t.lessThanKm : fmt(t.kmAway, { n: clinic.distance_km ?? '–' })} · {clinic.teleconsult ? t.videoConsult : t.inPerson}
                </div>
              </div>
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              <a className="btn soft sm" href={`tel:${clinic.phone.replace(/\s/g, '')}`} style={{ textDecoration: 'none' }}>
                <Phone size={15} /> {t.call}
              </a>
              <button
                className="btn sm"
                onClick={() => open({ kind: 'voice', seed: fmt(t.bookAt, { specialty: specialty(t, filter), clinic: clinic.name }) })}
              >
                {t.bookByVoice}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
