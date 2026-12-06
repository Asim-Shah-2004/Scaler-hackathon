import { TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PageHead, TopBar } from '../components/TopBar'
import { api } from '../lib/api'
import { locale, todayIso, when } from '../lib/format'
import { fmt } from '../lib/i18n'
import { useApp } from '../state'

const FLOWS = ['light', 'medium', 'heavy'] as const

function Strip({ last, average }: { last?: string; average: number }) {
  const { language } = useApp()
  const today = new Date(todayIso())
  const start = last ? new Date(last) : today
  const days = Array.from({ length: 14 }, (_, i) => new Date(today.getTime() + (i - 3) * 86400000))
  return (
    <div className="chips scroll" style={{ marginTop: 18 }}>
      {days.map((day) => {
        const offset = Math.round((day.getTime() - start.getTime()) / 86400000)
        const position = ((offset % average) + average) % average
        const period = position < 5
        const fertile = position >= average - 16 && position <= average - 12
        const isToday = day.getTime() === today.getTime()
        return (
          <div
            key={day.toISOString()}
            style={{
              display: 'grid',
              justifyItems: 'center',
              gap: 4,
              minWidth: 46,
              padding: '10px 0',
              borderRadius: 16,
              background: isToday ? 'var(--forest)' : 'var(--surface)',
              color: isToday ? '#fff' : 'var(--ink)',
            }}
          >
            <span className="tiny" style={{ color: 'inherit', opacity: 0.7 }}>
              {day.toLocaleDateString(locale(language), { weekday: 'narrow' })}
            </span>
            <b>{day.getDate()}</b>
            <span style={{ width: 7, height: 7, borderRadius: 4, background: period ? 'var(--clay)' : fertile ? 'var(--leaf)' : 'transparent' }} />
          </div>
        )
      })}
    </div>
  )
}

export function Cycle({ logRequest, onLogShown }: { logRequest: number; onLogShown: () => void }) {
  const { t, home, language, refresh, toast, open } = useApp()
  const [flow, setFlow] = useState<(typeof FLOWS)[number]>('medium')
  const [pain, setPain] = useState(3)
  const [date, setDate] = useState(todayIso())
  const log = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!logRequest || !log.current) return
    log.current.focus({ preventScroll: true })
    log.current.scrollIntoView({ block: 'start' })
    onLogShown()
  }, [logRequest, onLogShown])
  const cycle = home?.cycle
  const flowLabel = { light: t.flowLight, medium: t.flowMedium, heavy: t.flowHeavy }

  const save = async () => {
    await api.logPeriod({ start_date: date, flow, pain })
    await refresh()
    toast(t.saved)
  }

  return (
    <div className="page">
      <TopBar />
      <PageHead eyebrow={t.toolCycle} title={t.cycleTitle} />
      <div className="card meadow private" style={{ padding: 20 }}>
        {cycle && cycle.status !== 'empty' ? (
          <>
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <div className="grow">
                {(cycle.days_until_next ?? 0) < 0 ? (
                  <div className="subtitle">{fmt(t.periodLate, { n: -(cycle.days_until_next ?? 0) })}</div>
                ) : (
                  <>
                    <div style={{ fontSize: 46, fontWeight: 700, lineHeight: 1 }}>{cycle.days_until_next ?? 0}</div>
                    <div className="small">{t.daysLeft}</div>
                  </>
                )}
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="strong">{when(cycle.next_start, language)}</div>
                {cycle.cycle_day && <div className="tiny">{fmt(t.dayOf, { n: cycle.cycle_day })}</div>}
              </div>
            </div>
            <Strip last={cycle.last_start} average={cycle.average_cycle_days ?? 28} />
            <div className="row tiny" style={{ marginTop: 14, gap: 14 }}>
              <span className="row" style={{ gap: 6 }}>
                <i className="dot" style={{ background: 'var(--clay)' }} /> {t.periodLegend}
              </span>
              <span className="row" style={{ gap: 6 }}>
                <i className="dot" style={{ background: 'var(--leaf)' }} /> {t.fertileLegend}
              </span>
              <span>{fmt(t.average, { n: cycle.average_cycle_days ?? 28 })}</span>
            </div>
          </>
        ) : (
          <div className="body">{t.logPeriodHint}</div>
        )}
      </div>
      {cycle?.irregular && (
        <div className="card sand row" style={{ marginTop: 12, alignItems: 'flex-start' }}>
          <TriangleAlert size={20} color="var(--clay)" />
          <div className="grow">
            <div className="small strong">{t.irregular}</div>
            <button className="link" style={{ marginTop: 8 }} onClick={() => open({ kind: 'voice', seed: t.irregularPrompt })}>
              {t.talkAboutIt}
            </button>
          </div>
        </div>
      )}
      <div className="section" data-tour="cycle-log">
        <h2 ref={log} tabIndex={-1} className="eyebrow" style={{ margin: '0 0 10px', scrollMarginTop: 16 }}>{t.logPeriod}</h2>
        <div className="card stack" style={{ gap: 16 }}>
          <label className="row">
            <span className="grow strong">{t.startDate}</span>
            <input type="date" value={date} max={todayIso()} onChange={(event) => setDate(event.target.value)} />
          </label>
          <div>
            <div className="small" style={{ marginBottom: 8 }}>{t.flow}</div>
            <div className="chips">
              {FLOWS.map((key) => (
                <button key={key} className={`chip ${flow === key ? 'on' : ''}`} onClick={() => setFlow(key)}>
                  {flowLabel[key]}
                </button>
              ))}
            </div>
          </div>
          <label className="stack" style={{ gap: 6 }}>
            <span className="small">
              {t.pain} {pain}/10
            </span>
            <input type="range" min={0} max={10} value={pain} onChange={(event) => setPain(Number(event.target.value))} style={{ accentColor: 'var(--sage)' }} />
          </label>
          <button className="btn block" onClick={save}>
            {t.save}
          </button>
        </div>
      </div>
      {home && home.periods.length > 0 && (
        <div className="section">
          <div className="eyebrow" style={{ marginBottom: 10 }}>{t.history}</div>
          <div className="card" style={{ padding: '4px 18px' }}>
            {home.periods.map((entry) => (
              <div key={entry.id} className="list-row">
                <div className="grow strong">{when(entry.start_date, language)}</div>
                <span className="small">
                  {entry.flow ? flowLabel[entry.flow as (typeof FLOWS)[number]] : ''} {entry.pain != null ? `· ${entry.pain}/10` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
