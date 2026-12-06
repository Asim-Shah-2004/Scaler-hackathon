import { Activity, Baby, BookOpen, Droplet, HeartPulse, Moon, Sparkles, Sun, Waves } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { when } from '../lib/format'
import { fmt } from '../lib/i18n'
import type { CycleDay, Period } from '../lib/types'
import { useApp } from '../state'

const cycleSource = 'https://womenshealth.gov/menstrual-cycle/your-menstrual-cycle'
const pregnancySource = 'https://www.nhs.uk/best-start-in-life/pregnancy/week-by-week-guide-to-pregnancy/'
const menopauseSource = 'https://womenshealth.gov/menopause/menopause-basics'
const dayMs = 86_400_000
const dateValue = (day: string) => Date.parse(day + 'T00:00:00Z')
const daysBetween = (first: string, second: string) => Math.round((dateValue(second) - dateValue(first)) / dayMs)

type Phase = 'period' | 'fertile' | 'ovulation' | 'forecast' | 'unknown'

export function cyclePhase(day: string, period?: Period, fertile?: [string, string], forecast?: string, ovulation?: string): Phase {
  if (period) return 'period'
  if (ovulation === day) return 'ovulation'
  if (fertile && day >= fertile[0] && day <= fertile[1]) return 'fertile'
  return forecast === day ? 'forecast' : 'unknown'
}

export function CycleHighlights({ day, period, preceding, entry, phase, onCheckIn }: {
  day: string; period?: Period; preceding?: Period; entry?: CycleDay; phase: Phase; onCheckIn: () => void
}) {
  const { t, language, open } = useApp()
  const phaseLabel = { period: t.cycleBleedingLabel, fertile: t.cycleFertilityEstimate, ovulation: t.cycleOvulationEstimate, forecast: t.cycleEstimate, unknown: t.cycleSelectedDate }
  const icons = { period: Droplet, fertile: Sparkles, ovulation: Sparkles, forecast: Moon, unknown: Sun }
  const Icon = icons[phase]
  const tip = phase === 'period' ? t.cycleTipPeriod : phase === 'fertile' || phase === 'ovulation' ? t.cycleTipFertile : t.cycleTipDaily
  return <section className="cycle-highlights private" data-tour="cycle-highlights">
    <div className="cycle-date-summary" data-tone={phase}>
      <div className="cycle-emblem"><Icon size={23} /></div>
      <div><small>{when(day, language)}</small><h2>{phaseLabel[phase]}</h2>
        {preceding && <p>{fmt(t.cycleDayNumber, { n: daysBetween(preceding.start_date, day) + 1 })}</p>}
      </div>
      {period?.end_date && <div className="cycle-duration"><strong>{daysBetween(period.start_date, period.end_date) + 1}</strong><small>{t.cycleDaysUnit}</small></div>}
    </div>
    <div className="cycle-tip">
      <div className="cycle-tip-icon"><BookOpen size={20} /></div>
      <div><h3>{t.cycleTodayTip}</h3><p>{tip}</p>
        <a href={cycleSource} target="_blank" rel="noreferrer">{t.cycleLearnMore}</a>
      </div>
    </div>
    <button type="button" className="cycle-insight-link" onClick={onCheckIn}><HeartPulse size={19} />
      <span>{t.cycleCheckIn}</span><small>{entry?.symptoms.length ? fmt(t.cycleRecordedCount, { n: entry.symptoms.length }) : t.cycleReviewDay}</small>
    </button>
    <button type="button" className="btn sm ghost" onClick={() => open({ kind: 'voice', seed: t.cycleDiscussTip })}>{t.askSakhi}</button>
  </section>
}

export function CyclePeriodChart({ periods, onDay }: { periods: Period[]; onDay: (day: string) => void }) {
  const { t, language } = useApp()
  const points = periods.filter(period => period.end_date && period.end_date >= period.start_date)
    .slice(0, 8).reverse().map(period => ({ day: period.start_date, value: daysBetween(period.start_date, period.end_date!) + 1 }))
  const peak = Math.max(1, ...points.map(point => point.value))
  return <div className="cycle-visual cycle-period-chart">
    <div className="cycle-chart-title"><Droplet size={20} /><h3>{t.cyclePeriodLength}</h3></div>
    {points.length ? <div className="cycle-bars" aria-label={t.cyclePeriodLength}>{points.map(point =>
      <button type="button" key={point.day} onClick={() => onDay(point.day)}
        aria-label={`${when(point.day, language)}, ${point.value} ${t.cycleDaysUnit}`}>
        <strong>{point.value}</strong><i style={{height: `${25 + point.value / peak * 64}px`}} /><small>{when(point.day, language).split(',').at(-1)?.trim()}</small>
      </button>
    )}</div> : <p>{t.cyclePeriodLengthEmpty}</p>}
  </div>
}

const moodColors = ['#8db9a3','#a4abd5','#e2ad77','#db91a2','#6da8b4']

export function CycleMoodChart({ entries }: { entries: CycleDay[] }) {
  const { t } = useApp()
  const moods = [{ id: 'calm', text: t.cycleCalm }, { id: 'low', text: t.cycleLow }, { id: 'anxious', text: t.cycleAnxious },
    { id: 'irritable', text: t.cycleIrritable }, { id: 'happy', text: t.cycleHappy }]
  const counts = moods.map((mood, index) => ({ ...mood, color: moodColors[index], count: entries.filter(entry => entry.mood === mood.id).length })).filter(mood => mood.count)
  const total = counts.reduce((sum, mood) => sum + mood.count, 0)
  let angle = 0
  const stops = counts.map(mood => {
    const next = angle + mood.count / total * 360
    const stop = `${mood.color} ${angle}deg ${next}deg`
    angle = next
    return stop
  }).join(',')
  return <div className="cycle-visual">
    <div className="cycle-chart-title"><Sun size={20} /><h3>{t.cycleMood}</h3></div>
    {total ? <div className="cycle-mood-layout">
      <div className="cycle-donut" aria-hidden="true" style={{background: `conic-gradient(${stops})`}}><span>{total}</span></div>
      <ul>{counts.map(mood => <li key={mood.id}><i style={{background: mood.color}} /><span>{mood.text}</span><b>{mood.count}</b></li>)}</ul>
    </div> : <p>{t.cycleNoMetric}</p>}
  </div>
}

export function CycleTrend({ points, max, label, onDay }: {
  points: { day: string; value: number }[]; max: number; label: string; onDay: (day: string) => void
}) {
  const { t, language } = useApp()
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const node = canvas.current
    if (!node || points.length === 0) return
    const paint = () => {
      const width = node.clientWidth
      const height = node.clientHeight
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      node.width = width * ratio
      node.height = height * ratio
      const context = node.getContext('2d')
      if (!context || !width) return
      context.scale(ratio, ratio)
      const gutter = 13
      const baseline = height - gutter
      const plotHeight = height - 2 * gutter
      const coordinates = [...points].reverse().map((point, index) => ({
        x: width * (index + .5) / points.length,
        y: baseline - point.value / max * plotHeight,
      }))
      context.strokeStyle = '#e4dced'
      for (let line = 0; line < 4; line++) {
        const y = gutter + line * plotHeight / 3
        const grid = new Path2D()
        grid.moveTo(0, y)
        grid.lineTo(width, y)
        context.stroke(grid)
      }
      const path = new Path2D()
      coordinates.forEach(({ x, y }, index) => index ? path.lineTo(x, y) : path.moveTo(x, y))
      const area = new Path2D(path)
      area.lineTo(coordinates.at(-1)!.x, baseline)
      area.lineTo(coordinates[0].x, baseline)
      area.closePath()
      const gradient = context.createLinearGradient(0, 0, 0, height)
      gradient.addColorStop(0, '#a895dbb0')
      gradient.addColorStop(1, '#b6a1dd0a')
      context.fillStyle = gradient
      context.fill(area)
      context.strokeStyle = '#765aa8'
      context.lineWidth = 2.5
      context.lineJoin = 'round'
      context.stroke(path)
      for (const { x, y } of coordinates) {
        const marker = new Path2D()
        marker.arc(x, y, 4, 0, Math.PI * 2)
        context.fillStyle = '#765aa8'
        context.fill(marker)
      }
    }
    const observer = new ResizeObserver(paint)
    observer.observe(node)
    paint()
    return () => observer.disconnect()
  }, [points, max])
  if (!points.length) return <p>{t.cycleNoMetric}</p>
  return <div className="cycle-trend" aria-label={label}>
    <canvas ref={canvas} aria-hidden="true" />
    <div className="cycle-trend-points">{[...points].reverse().map(point =>
      <button key={point.day} onClick={() => onDay(point.day)} type="button" aria-label={`${when(point.day, language)}, ${label} ${point.value}`}>
        <strong>{new Intl.NumberFormat(language).format(point.value)}</strong>
        <small>{when(point.day, language).split(',').at(-1)?.trim()}</small>
      </button>
    )}</div>
  </div>
}

export function CycleCheckIn({ day, entry, recent, onDiary }: { day: string; entry?: CycleDay; recent: CycleDay[]; onDiary: () => void }) {
  const { t, language, home, open } = useApp()
  const lastStart = home?.cycle.last_start
  const currentDay = home?.cycle.cycle_day
  return <div className="cycle-view-stack">
    <section className="cycle-visual cycle-checkin-hero private">
      <div className="cycle-chart-title"><HeartPulse size={24} /><h2>{t.cycleCheckIn}</h2></div>
      <p>{when(day, language)}</p>
      {lastStart && currentDay != null && <div className="cycle-checkin-row">
        <strong>{t.cycleLastRecorded} · {when(lastStart, language)}</strong>
        <span>{fmt(t.cycleDaysSince, { n: currentDay - 1 })}</span>
      </div>}
      {entry?.symptoms.length ? <ul className="cycle-symptoms">{entry.symptoms.map(text => <li key={text}><span>{text}</span><Activity size={16} /></li>)}</ul> : <p>{t.cycleCheckInEmpty}</p>}
      <button type="button" className="btn" onClick={onDiary}>{t.cycleDiary}</button>
      <button type="button" className="btn ghost sm" onClick={() => open({ kind: 'voice', seed: t.firstTaskLate })}>{t.cycleTalkLate}</button>
    </section>
    <section className="cycle-visual private">
      <div className="cycle-chart-title"><Waves size={21} /><h3>{t.cycleRecentCheckIns}</h3></div>
      {recent.filter(item => item.symptoms.length).slice(0, 4).map(item => <div className="cycle-checkin-row" key={item.day}><strong>{when(item.day, language)}</strong><span>{item.symptoms.join(' · ')}</span></div>)}
      {!recent.some(item => item.symptoms.length) && <p>{t.cycleCheckInEmpty}</p>}
    </section>
    <CycleMoodChart entries={recent.slice(0, 30)} />
    <section className="cycle-visual cycle-life-stage">
      <div className="cycle-chart-title"><Sparkles size={21} /><h3>{t.cyclePerimenopause}</h3></div>
      <p>{t.cyclePerimenopauseBody}</p>
      <a href={menopauseSource} target="_blank" rel="noreferrer">{t.cycleLearnMore}</a>
    </section>
  </div>
}

export function CyclePregnancy({ today }: { today: string }) {
  const { t, profile, setProfile, refresh, toast, language } = useApp()
  const [due, setDue] = useState(profile?.pregnant ? profile.due_date ?? '' : '')
  const [editing, setEditing] = useState(!due)
  const [saving, setSaving] = useState(false)
  const [previewWeek, setPreviewWeek] = useState<number | null>(null)
  const saved = profile?.pregnant ? profile.due_date : null
  const age = saved && /^\d{4}-\d{2}-\d{2}$/.test(saved) ? 280 - daysBetween(today, saved) : null
  const week = age != null && age >= 0 && age <= 307 ? Math.floor(age / 7) : null
  const displayWeek = previewWeek ?? week
  const phase = displayWeek == null || displayWeek < 13 ? 1 : displayWeek < 28 ? 2 : 3
  const guide = displayWeek != null && displayWeek >= 4 && displayWeek <= 41
    ? `${pregnancySource}${phase === 1 ? '1st' : phase === 2 ? '2nd' : '3rd'}-trimester/week-${displayWeek}/`
    : pregnancySource
  async function save(enabled: boolean) {
    setSaving(true)
    try {
      const result = await api.updateMe({ pregnant: enabled, ...(enabled ? { due_date: due } : {}) })
      setProfile(result)
      await refresh()
      setPreviewWeek(null)
      setEditing(!enabled)
      toast(t.saved)
    } catch {
      toast(t.networkProblem)
    } finally {
      setSaving(false)
    }
  }
  return <div className="cycle-view-stack">
    <section className="cycle-pregnancy-hero private">
      <h2>{t.cyclePregnancy}</h2>
      <div className="cycle-pregnancy-art" aria-hidden="true"><span /><span /><Baby size={76} strokeWidth={1.05} /><Sparkles size={26} /></div>
      {week != null && age != null && <div className="cycle-gestation">
        <strong>{fmt(t.cycleGestation, { week, days: age % 7 })}</strong>
        <small>{fmt(t.cycleTrimester, { n: week < 13 ? 1 : week < 28 ? 2 : 3 })}</small>
      </div>}
      {saved && <p>{t.cycleDueDate} · {when(saved, language)}</p>}
      {(!saved || week == null) && <p>{t.cyclePregnancyIntro}</p>}
      {!editing && <button type="button" className="btn sm ghost" onClick={() => setEditing(true)}>{t.edit}</button>}
    </section>
    {editing && <form className="cycle-visual cycle-selected" onSubmit={event => { event.preventDefault(); void save(true) }}>
      <label>{t.cycleDueDate}<input type="date" value={due} min={new Date(dateValue(today)-27*dayMs).toISOString().slice(0,10)} max={new Date(dateValue(today)+280*dayMs).toISOString().slice(0,10)} required onChange={event => setDue(event.target.value)} /></label>
      <button type="submit" className="btn" disabled={saving}>{t.save}</button>
      {saved && <button type="button" className="btn sm ghost" disabled={saving} onClick={() => void save(false)}>{t.cycleStopPregnancy}</button>}
    </form>}
    <section className="cycle-visual cycle-selected">
      <div className="cycle-chart-title"><BookOpen size={21} /><h3>{t.cyclePregnancyGuide}</h3></div>
      <label>{t.cycleBrowseWeek}<select value={displayWeek != null && displayWeek >= 4 && displayWeek <= 41 ? displayWeek : ''}
        onChange={event => setPreviewWeek(event.target.value ? Number(event.target.value) : null)}>
        <option value="">—</option>
        {Array.from({length:38}, (_, index) => index + 4).map(n => <option value={n} key={n}>{fmt(t.cycleWeek, { n })}</option>)}
      </select></label>
      <a href={guide} target="_blank" rel="noreferrer">{t.cycleLearnMore} · NHS</a>
    </section>
  </div>
}
