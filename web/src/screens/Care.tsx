import { AlarmClock, Building2, CalendarCheck2, MapPinned, Phone, Trash2, Video } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { ago, SPECIALTY, time12, when } from '../lib/format'
import type { Facility } from '../lib/types'
import { useApp } from '../state'

const FILTERS = ['gynaecology', 'endocrinology', 'obstetrics', 'mental_health', 'nutrition']

export function Care() {
  const { t, home, language, refresh, toast, openTalk } = useApp()
  const [specialty, setSpecialty] = useState('gynaecology')
  const [facilities, setFacilities] = useState<Facility[]>([])

  useEffect(() => {
    api.facilities(specialty).then(setFacilities).catch(() => setFacilities([]))
  }, [specialty, home?.profile.city, home?.profile.lat])

  const run = async (action: () => Promise<unknown>, message: string) => {
    await action()
    await refresh()
    toast(message)
  }

  return (
    <div className="screen">
      <div className="h1">{t.care}</div>

      <div className="section-title">{t.appointments}</div>
      <div className="box sky">
        {home?.appointments.length ? (
          home.appointments.map((a) => (
            <div key={a.id} className="list-item" style={{ borderColor: 'rgba(17,17,19,.08)' }}>
              <span className="disc">{a.mode === 'teleconsult' ? <Video size={17} /> : <CalendarCheck2 size={17} />}</span>
              <div className="grow">
                <div style={{ fontWeight: 700 }}>{when(a.slot, language)}</div>
                <div className="tiny muted ellipsis">
                  {SPECIALTY[a.specialty]} · {a.facility_name}
                </div>
              </div>
              <button className="round-btn" aria-label="Cancel" onClick={() => run(() => api.cancelAppointment(a.id), t.dismissed)}>
                <Trash2 size={17} />
              </button>
            </div>
          ))
        ) : (
          <div className="small muted">{t.noAppointment}</div>
        )}
      </div>

      <div className="section-title">{t.reminders}</div>
      <div className="box peach">
        {home?.reminders.length ? (
          home.reminders.map((r) => (
            <div key={r.id} className="list-item" style={{ borderColor: 'rgba(17,17,19,.08)' }}>
              <span className="disc">
                <AlarmClock size={17} />
              </span>
              <div className="grow">
                <div style={{ fontWeight: 700 }}>{r.title}</div>
                <div className="tiny muted">
                  {r.times.map(time12).join(', ')}
                  {r.days ? ` · ${r.days} days` : ''}
                  {r.on ? ` · ${when(r.on, language)}` : ''}
                </div>
              </div>
              <button className="round-btn" aria-label="Stop" onClick={() => run(() => api.stopReminder(r.id), t.dismissed)}>
                <Trash2 size={17} />
              </button>
            </div>
          ))
        ) : (
          <div className="small muted">{t.noReminders}</div>
        )}
      </div>

      {home && home.care.referrals.length > 0 && (
        <>
          <div className="section-title">{t.referrals}</div>
          <div className="box">
            {home.care.referrals.map((r) => (
              <div key={r.id} className="list-item">
                <span className="disc">
                  <MapPinned size={17} />
                </span>
                <div className="grow">
                  <div style={{ fontWeight: 700 }}>{r.facility_name}</div>
                  <div className="tiny muted">{SPECIALTY[r.specialty]}</div>
                </div>
                <span className="tag">
                  <span className="dot" style={{ background: 'var(--yellow)' }} />
                  {r.status}
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="section-title">{t.nearYou}</div>
      <div className="chips">
        {FILTERS.map((key) => (
          <button
            key={key}
            className="chip"
            style={key === specialty ? { background: 'var(--ink)', color: '#fff' } : undefined}
            onClick={() => setSpecialty(key)}
          >
            {SPECIALTY[key]}
          </button>
        ))}
      </div>
      <div className="col" style={{ marginTop: 10 }}>
        {facilities.map((f) => (
          <div key={f.id} className="box">
            <div className="row">
              <span className="disc" style={{ background: 'var(--bg)' }}>
                <Building2 size={17} />
              </span>
              <div className="grow">
                <div style={{ fontWeight: 700 }}>{f.name}</div>
                <div className="tiny muted">
                  {f.distance_km} km · {f.teleconsult ? 'Video consult available' : 'In-person'} · demo partner
                </div>
              </div>
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              <a className="pill soft sm" href={`tel:${f.phone.replace(/\s/g, '')}`} style={{ textDecoration: 'none' }}>
                <Phone size={15} /> {t.call}
              </a>
              <button className="pill sm" onClick={() => openTalk(`${f.name} में ${SPECIALTY[specialty]} से अपॉइंटमेंट चाहिए`)}>
                {t.bookByVoice}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="section-title">{t.timeline}</div>
      <div className="box">
        {home?.timeline.length ? (
          home.timeline.map((event) => (
            <div key={event.id} className="list-item">
              <div className="grow">
                <div className="small" style={{ fontWeight: 600 }}>
                  {event.title}
                </div>
                {event.detail && <div className="tiny muted">{event.detail}</div>}
              </div>
              <span className="tiny muted">{ago(event.created_at)}</span>
            </div>
          ))
        ) : (
          <div className="empty">No updates yet</div>
        )}
      </div>
    </div>
  )
}
