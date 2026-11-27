import { Droplet, Mic, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { api } from '../lib/api'
import { todayIso, when } from '../lib/format'
import { useApp } from '../state'

const FLOWS = ['light', 'medium', 'heavy'] as const

function Strip({ last, average }: { last?: string; average: number }) {
  const today = new Date(todayIso())
  const start = last ? new Date(last) : today
  const days = Array.from({ length: 14 }, (_, i) => new Date(today.getTime() + (i - 3) * 86400000))
  return (
    <div className="chips" style={{ marginTop: 14 }}>
      {days.map((day) => {
        const offset = Math.round((day.getTime() - start.getTime()) / 86400000)
        const cycleDay = ((offset % average) + average) % average
        const period = cycleDay < 5
        const fertile = cycleDay >= average - 16 && cycleDay <= average - 12
        const isToday = day.getTime() === today.getTime()
        return (
          <div
            key={day.toISOString()}
            style={{
              display: 'grid',
              justifyItems: 'center',
              gap: 4,
              minWidth: 44,
              padding: '10px 0',
              borderRadius: 18,
              background: isToday ? 'var(--ink)' : '#fff',
              color: isToday ? '#fff' : 'var(--ink)',
            }}
          >
            <span className="tiny" style={{ opacity: 0.6 }}>
              {day.toLocaleDateString('en-IN', { weekday: 'narrow' })}
            </span>
            <b>{day.getDate()}</b>
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                background: period ? 'var(--accent)' : fertile ? 'var(--blue)' : 'transparent',
              }}
            />
          </div>
        )
      })}
    </div>
  )
}

export function Cycle() {
  const { t, home, language, refresh, toast, openTalk } = useApp()
  const [flow, setFlow] = useState<(typeof FLOWS)[number]>('medium')
  const [pain, setPain] = useState(3)
  const [date, setDate] = useState(todayIso())
  const cycle = home?.cycle

  const save = async () => {
    await api.logPeriod({ start_date: date, flow, pain })
    await refresh()
    toast(t.confirmed)
  }

  return (
    <div className="screen">
      <div className="h1">{t.cycle}</div>
      <div className="box lilac" style={{ marginTop: 14, padding: 20 }}>
        {cycle && cycle.status !== 'empty' ? (
          <>
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <div className="grow">
                <div className="tiny muted">{t.periodIn}</div>
                <div style={{ fontSize: 44, fontWeight: 800, lineHeight: 1 }}>
                  {Math.max(0, cycle.days_until_next ?? 0)}
                  <span style={{ fontSize: 16, fontWeight: 600 }}> {t.days}</span>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="tiny muted">
                  {t.dayOfCycle} {cycle.cycle_day ?? '–'}
                </div>
                <div className="small" style={{ fontWeight: 700 }}>
                  {when(cycle.next_start, language)}
                </div>
              </div>
            </div>
            <Strip last={cycle.last_start} average={cycle.average_cycle_days ?? 28} />
            <div className="row small" style={{ marginTop: 12, gap: 14 }}>
              <span className="row" style={{ gap: 6 }}>
                <i style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--accent)' }} /> {t.periodLegend}
              </span>
              <span className="row" style={{ gap: 6 }}>
                <i style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--blue)' }} /> {t.fertileLegend}
              </span>
              <span className="muted">
                {t.average} {cycle.average_cycle_days}
              </span>
            </div>
          </>
        ) : (
          <div className="small muted">{t.noCycle}</div>
        )}
      </div>

      {cycle?.irregular && (
        <div className="box butter row" style={{ marginTop: 12 }}>
          <TriangleAlert size={20} />
          <div className="grow small" style={{ fontWeight: 600 }}>
            {t.irregular}
          </div>
          <button className="pill sm" onClick={() => openTalk('मेरे पीरियड्स अनियमित हैं, डॉक्टर से बात करनी है')}>
            <Mic size={15} />
          </button>
        </div>
      )}

      <div className="section-title">{t.logPeriod}</div>
      <div className="box col">
        <label className="row">
          <span className="grow small" style={{ fontWeight: 600 }}>
            {t.startDate}
          </span>
          <input type="date" value={date} max={todayIso()} onChange={(event) => setDate(event.target.value)} />
        </label>
        <div className="row">
          {FLOWS.map((key) => (
            <button key={key} className={`pill sm ${flow === key ? '' : 'soft'}`} style={{ flex: 1 }} onClick={() => setFlow(key)}>
              {key}
            </button>
          ))}
        </div>
        <label className="col" style={{ gap: 6 }}>
          <span className="small" style={{ fontWeight: 600 }}>
            {t.pain} {pain}/10
          </span>
          <input type="range" min={0} max={10} value={pain} onChange={(event) => setPain(Number(event.target.value))} />
        </label>
        <button className="pill block" onClick={save}>
          <Droplet size={18} /> {t.save}
        </button>
      </div>

      {home && home.periods.length > 0 && (
        <>
          <div className="section-title">{t.history}</div>
          <div className="box">
            {home.periods.map((p) => (
              <div key={p.id} className="list-item">
                <div className="grow" style={{ fontWeight: 600 }}>
                  {when(p.start_date, language)}
                </div>
                <span className="tiny muted">
                  {p.flow ?? ''} {p.pain != null ? `· pain ${p.pain}/10` : ''}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
