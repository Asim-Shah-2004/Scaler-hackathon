import { ChevronLeft, ChevronRight, CircleHelp, CirclePlus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CycleCheckIn, CycleHighlights, CycleMoodChart, CyclePeriodChart, CyclePregnancy, CycleTrend, cyclePhase } from '../components/CycleInsights'
import { PageHead, TopBar } from '../components/TopBar'
import { Tour } from '../components/Tour'
import { api } from '../lib/api'
import { locale, todayIso, when } from '../lib/format'
import { guides, pageSteps } from '../lib/guides'
import { read, write } from '../lib/storage'
import type { CycleDay, CycleDayDraft, CyclePanel, Period, UiAction } from '../lib/types'
import { useApp } from '../state'
import '../styles/cycle.css'

export type CycleRequest = Extract<UiAction, { type: 'open_period_log' | 'open_cycle_view' }>

const FLOWS = ['light', 'medium', 'heavy'] as const
const PANELS = ['calendar', 'diary', 'patterns'] as const
const MOODS = ['calm', 'low', 'anxious', 'irritable', 'happy'] as const
const TEST_RESULTS = ['negative', 'positive', 'unclear'] as const
const CHART_METRICS = ['pain', 'sleep_hours', 'energy', 'weight_kg', 'temperature_c', 'water_ml'] as const
const EMPTY: CycleDayDraft = {
  symptoms: [], mood: null, energy: null, sleep_hours: null, pain: null, flow: null,
  temperature_c: null, weight_kg: null, water_ml: null, note: '', activity: '', medication: '',
  cervical_observation: '', ovulation_test: null, pregnancy_test: null,
}
const dayDate = (day: string) => new Date(`${day}T12:00:00Z`)
const iso = (day: Date) => day.toISOString().slice(0, 10)

function shiftMonth(day: string, direction: number) {
  const month = dayDate(day)
  month.setUTCDate(1)
  month.setUTCMonth(month.getUTCMonth() + direction)
  return iso(month)
}

function monthDays(month: string, startsMonday: boolean) {
  const first = dayDate(shiftMonth(month, 0))
  const offset = (first.getUTCDay() + (startsMonday ? 6 : 0)) % 7
  const end = dayDate(shiftMonth(month, 1))
  end.setUTCDate(0)
  const count = Math.ceil((end.getUTCDate() + offset) / 7) * 7
  first.setUTCDate(1 - offset)
  return Array.from({ length: count }, (_, index) => {
    const day = new Date(first)
    day.setUTCDate(day.getUTCDate() + index)
    return iso(day)
  })
}

export function Cycle({ requested, onRequestShown }: { requested: CycleRequest | null; onRequestShown: () => void }) {
  const { t, home, language, refresh, toast, setCycleView } = useApp()
  const today = todayIso()
  const [day, setDay] = useState(today)
  const [month, setMonth] = useState(() => shiftMonth(today, 0))
  const [panel, setPanel] = useState<CyclePanel>('calendar')
  const [tour, setTour] = useState(false)
  const [showFertility, setShowFertility] = useState(() => read('cr.cycle.fertility', true))
  const [startsMonday, setStartsMonday] = useState(() => read('cr.cycle.monday', true))
  const [metric, setMetric] = useState<(typeof CHART_METRICS)[number]>('pain')
  const [voiceDraft, setVoiceDraft] = useState<{ day: string; values: Partial<CycleDayDraft> } | null>(null)
  const [entries, setEntries] = useState<CycleDay[]>([])
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [periodStart, setPeriodStart] = useState(today)
  const [periodEnd, setPeriodEnd] = useState('')
  const [periodFlow, setPeriodFlow] = useState<(typeof FLOWS)[number] | null>(null)
  const [periodPain, setPeriodPain] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const log = useRef<HTMLHeadingElement>(null)
  const cycle = home?.cycle
  const fertility = showFertility && !home?.profile.pregnant && cycle && cycle.logged >= 3 && !cycle.irregular ? cycle.fertile_window : undefined
  const forecastDate = home?.profile.pregnant ? undefined : cycle?.next_start
  const estimate = fertility && new Date((dayDate(fertility[0]).getTime() + dayDate(fertility[1]).getTime()) / 2)
  const ovulation = estimate && iso(estimate) >= today ? iso(estimate) : undefined
  const periods = home?.periods ?? []
  const dateLocale = locale(language)
  const flowLabels = { light: t.flowLight, medium: t.flowMedium, heavy: t.flowHeavy }
  const labels = { calendar: t.cycleCalendar, diary: t.cycleDiary, patterns: t.cyclePatterns, pregnancy: t.cyclePregnancy, checkin: t.cycleCheckIn }
  const precedingPeriod = periods.find(period => period.start_date <= day)
  const dayEntry = entries.find(entry => entry.day === day)
  const selectedPeriod = periods.find(period => day >= period.start_date && day <= (period.end_date ?? period.start_date))
  const phase = cyclePhase(day, selectedPeriod, fertility, forecastDate, ovulation)
  const days = monthDays(month, startsMonday)
  const recent = [...entries].sort((a, b) => b.day.localeCompare(a.day))
  const graph = recent.flatMap(entry => entry[metric] == null ? [] : [{ day: entry.day, value: entry[metric] }]).slice(0, 7)
  const metricLabel = { pain: t.pain, sleep_hours: t.cycleSleep, energy: t.cycleEnergy, weight_kg: t.cycleWeight, temperature_c: t.cycleTemperature, water_ml: t.cycleWater }
  const graphMax = Math.max(({ pain: 10, sleep_hours: 24, energy: 5 } as Partial<Record<typeof metric, number>>)[metric] ?? 1, ...graph.map(point => point.value))

  useEffect(() => {
    let current = true
    api.cycleDays().then(list => { if (current) setEntries(list) })
      .catch(() => { if (current) setFailed(true) })
      .finally(() => { if (current) setLoaded(true) })
    return () => { current = false }
  }, [])

  useEffect(() => { setCycleView(panel, day) }, [panel, day, setCycleView])
  useEffect(() => () => setCycleView(), [setCycleView])

  useEffect(() => {
    if (!requested) return
    if (requested.type === 'open_period_log') {
      setPanel('calendar')
      setPeriodStart(selectedPeriod?.start_date ?? (day > today ? today : day))
      setPeriodEnd(selectedPeriod?.end_date ?? '')
      setPeriodFlow(FLOWS.find(flow => flow === selectedPeriod?.flow) ?? null)
      setPeriodPain(selectedPeriod?.pain ?? null)
      setEditing(true)
    } else {
      setPanel(requested.draft ? 'diary' : requested.panel)
      if (requested.month) {
        const movement = requested.month === 'next' ? 1 : -1
        moveMonth(movement)
      }
      if (requested.day && requested.day.length === 10 && !Number.isNaN(dayDate(requested.day).getTime())) {
        setDay(requested.day)
        setMonth(shiftMonth(requested.day, 0))
      }
      if (requested.draft) setVoiceDraft({ day: requested.day ?? day, values: requested.draft })
    }
    onRequestShown()
  }, [requested, onRequestShown, day, today, month, selectedPeriod])

  useEffect(() => {
    if (editing && panel === 'calendar') {
      log.current?.focus({ preventScroll: true })
      log.current?.scrollIntoView({ block: 'start' })
    }
  }, [editing, panel])

  function switchView(next: CyclePanel) {
    setPanel(next)
    window.scrollTo(0, 0)
  }

  function pick(date: string) {
    setDay(date)
    setMonth(shiftMonth(date, 0))
    setEditing(false)
  }

  function moveMonth(direction: number) {
    pick(shiftMonth(month, direction))
  }

  function openPeriod(period?: Period) {
    setEditing(true)
    setPeriodStart(period?.start_date ?? (day > today ? today : day))
    setPeriodEnd(period?.end_date ?? '')
    setPeriodFlow(FLOWS.find(flow => flow === period?.flow) ?? null)
    setPeriodPain(period?.pain ?? null)
  }

  async function savePeriod() {
    setSaving(true)
    try {
      await api.logPeriod({ start_date: periodStart, end_date: periodEnd || null, flow: periodFlow, pain: periodPain })
      await refresh()
      pick(periodStart)
      toast(t.saved)
    } catch {
      toast(t.networkProblem)
    } finally {
      setSaving(false)
    }
  }

  function selectHistory(date: string, next: CyclePanel) {
    pick(date)
    switchView(next)
  }

  return (
    <div className="page cycle-page" data-panel={panel}>
      <TopBar />
      <PageHead eyebrow={t.toolCycle} title={t.cycleTitle} />
      <button type="button" className="icon-btn cycle-help" aria-label={t.cycleTour} onClick={() => { setPanel('calendar'); setTour(true) }}><CircleHelp size={21} /></button>
      <div className="cycle-tabs" data-tour="cycle-tabs" role="group" aria-label={t.toolCycle}>
        {PANELS.map(item => <button type="button" key={item} aria-pressed={panel === item} onClick={() => switchView(item)}>{labels[item]}</button>)}
      </div>
      <nav className="cycle-visit-tabs" aria-label={t.cycleHealthViews}>
        {(['checkin', 'pregnancy'] as const).map(item => <button type="button" key={item} aria-pressed={panel === item} onClick={() => switchView(item)}>{labels[item]}</button>)}
      </nav>
      {panel === 'calendar' && <>
        <div className="cycle-actions cycle-quick-actions">
          <button type="button" className="btn sm" onClick={() => openPeriod(selectedPeriod)}>{selectedPeriod ? t.cycleEditPeriod : t.logPeriod}</button>
          <button type="button" className="btn sm soft" onClick={() => { pick(today); switchView('checkin') }}>{t.firstTaskLate}</button>
        </div>
        <section className="cycle-calendar private" aria-label={t.cycleCalendar} data-tour="cycle-calendar">
          <div className="row cycle-month">
            <button type="button" className="icon-btn" aria-label={t.cyclePreviousMonth} onClick={() => moveMonth(-1)}><ChevronLeft /></button>
            <h2>{dayDate(month).toLocaleDateString(dateLocale, { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h2>
            <button type="button" className="icon-btn" aria-label={t.cycleNextMonth} onClick={() => moveMonth(1)}><ChevronRight /></button>
          </div>
          <div className="cycle-grid">
            {days.slice(0, 7).map(date => <span className="cycle-weekday" key={date}>{dayDate(date).toLocaleDateString(dateLocale, { weekday: 'short', timeZone: 'UTC' })}</span>)}
            {days.map(date => {
              const period = periods.find(item => date >= item.start_date && date <= (item.end_date ?? item.start_date))
              const tracked = entries.some(entry => entry.day === date)
              const forecast = !period && date === forecastDate && date >= today
              const fertile = Boolean(fertility && date >= today && date >= fertility[0] && date <= fertility[1])
              const indicator = [period && t.periodLegend, forecast && t.cycleEstimate, fertile && t.cycleFertilityEstimate, ovulation === date && t.cycleOvulationEstimate, tracked && t.cycleDiary].filter(Boolean).join(', ')
              return <button
                type="button" key={date} aria-pressed={date === day} aria-current={date === today ? 'date' : undefined}
                aria-label={[dayDate(date).toLocaleDateString(dateLocale, { dateStyle: 'full', timeZone: 'UTC' }), indicator].filter(Boolean).join(', ')}
                data-outside={date.slice(0, 7) !== month.slice(0, 7)} data-period={Boolean(period)}
                data-forecast={forecast} data-diary={tracked} data-fertile={fertile} data-ovulation={ovulation === date} onClick={() => pick(date)}>
                {dayDate(date).toLocaleDateString(dateLocale, { day: 'numeric', timeZone: 'UTC' })}
              </button>
            })}
          </div>
          <div className="cycle-legend">
            <span><i data-key="period" />{t.periodLegend}</span>
            <span><i data-key="forecast" />{t.cycleEstimate}</span>
            <span><i data-key="diary" />{t.cycleDiary}</span>
            {fertility && <span><i data-key="fertility" />{t.cycleFertilityEstimate}</span>}
            {ovulation && <span><i data-key="ovulation" />{t.cycleOvulationEstimate}</span>}
          </div>
          {fertility && <details className="cycle-fertility-note"><summary>{t.cycleAboutEstimates}</summary><p className="tiny">{t.cycleFertilityCaution}</p></details>}
        </section>
        <section className="cycle-selected private">
          <div className="row">
            <div className="grow"><h2>{when(day, language)}</h2>
              {selectedPeriod && <small>{t.periodLegend}</small>}
              {forecastDate === day && !selectedPeriod && <small>{t.cycleEstimate}</small>}
            </div>
            <button type="button" className="btn sm soft" onClick={() => pick(today)}>{t.cycleToday}</button>
          </div>
          {day <= today && <div className="cycle-actions">
            <button type="button" className="btn sm ghost" onClick={() => switchView('diary')}>{t.cycleDiary}</button>
            <button type="button" className="btn sm" data-tour="cycle-log-button" onClick={() => openPeriod(selectedPeriod)}><CirclePlus size={16} />{selectedPeriod ? t.cycleEditPeriod : t.logPeriod}</button>
          </div>}
        </section>
        {editing && <section className="cycle-selected private" data-tour="cycle-log">
          <h2 ref={log} tabIndex={-1}>{t.logPeriod}</h2>
          <label>{t.startDate}<input type="date" value={periodStart} max={today} disabled={Boolean(periods.find(period => period.start_date === periodStart && period.id === selectedPeriod?.id))} onChange={event => setPeriodStart(event.target.value)} /></label>
          <label>{t.cycleEndDate}<input type="date" value={periodEnd} min={periodStart} max={today} onChange={event => setPeriodEnd(event.target.value)} /></label>
          <label>{t.flow}<select value={periodFlow ?? ''} onChange={event => setPeriodFlow(FLOWS.find(flow => flow === event.target.value) ?? null)}>
            <option value="">—</option>{FLOWS.map(flow => <option value={flow} key={flow}>{flowLabels[flow]}</option>)}
          </select></label>
          <label>{t.pain}<input type="number" min="0" max="10" value={periodPain ?? ''} onChange={event => setPeriodPain(event.target.value === '' ? null : Number(event.target.value))} /></label>
          <button type="button" className="btn" disabled={saving || !periodStart || Boolean(periodEnd && periodEnd < periodStart)} onClick={() => void savePeriod()}>{t.save}</button>
        </section>}
        <CycleHighlights day={day} period={selectedPeriod} preceding={home?.profile.pregnant ? undefined : precedingPeriod} phase={phase} entry={dayEntry} onCheckIn={() => switchView('checkin')} />
        <details className="cycle-options">
          <summary>{t.cycleCalendarOptions}</summary>
          <label className="cycle-toggle"><input type="checkbox" checked={showFertility} onChange={event => {
            setShowFertility(event.target.checked)
            write('cr.cycle.fertility', event.target.checked)
          }} /> {t.cycleShowFertility}</label>
          <label className="cycle-toggle"><input type="checkbox" checked={startsMonday} onChange={event => {
            setStartsMonday(event.target.checked)
            write('cr.cycle.monday', event.target.checked)
          }} /> {t.cycleStartMonday}</label>
        </details>
      </>}
      {panel === 'diary' && <section className="cycle-selected private" aria-label={t.cycleDiary}>
        <label>{t.cycleDiary}<input type="date" value={day} max={today} onChange={event => { if (event.target.value) pick(event.target.value) }} /></label>
        {day <= today && loaded && !failed && <CycleDiary key={day} day={day} existing={dayEntry}
          suggestion={voiceDraft?.day === day ? voiceDraft.values : undefined} showFertility={showFertility}
          onSaved={entry => { setEntries(current => [...current.filter(item => item.day !== day), entry]); setVoiceDraft(null) }} />}
        {failed && <p role="alert">{t.networkProblem}</p>}
      </section>}
      {panel === 'pregnancy' && <CyclePregnancy today={today} />}
      {panel === 'checkin' && <CycleCheckIn day={day} entry={dayEntry} recent={recent} onDiary={() => switchView('diary')} />}
      {panel === 'patterns' && <section className="cycle-selected private" aria-label={t.cyclePatterns}>
        <h2>{t.cyclePatterns}</h2>
        {forecastDate && <p>{t.cycleEstimate} · {when(forecastDate, language)}</p>}
        <div className="cycle-metrics">
          <div><strong>{cycle?.logged ?? 0}</strong>{t.periodLegend}</div>
          {cycle?.average_cycle_days && <div><strong>{cycle.average_cycle_days}</strong>{t.cycleAverageLabel}</div>}
          <div><strong>{entries.length}</strong>{t.cycleDiary}</div>
        </div>
        {cycle?.irregular && <p>{t.irregular}</p>}
        <CyclePeriodChart periods={periods} onDay={date => selectHistory(date, 'calendar')} />
        <CycleMoodChart entries={recent.slice(0, 30)} />
        {entries.length > 0 && <div className="cycle-chart" aria-label={t.cyclePatterns}>
          <label>{t.cyclePatterns}<select value={metric} onChange={event => setMetric(CHART_METRICS.find(key => key === event.target.value) ?? 'pain')}>
            {CHART_METRICS.map(key => <option key={key} value={key}>{metricLabel[key]}</option>)}
          </select></label>
          <CycleTrend points={graph} max={graphMax} label={metricLabel[metric]} onDay={date => selectHistory(date, 'diary')} />
        </div>}
        <h3>{t.history}</h3>
        {periods.map(period => <button type="button" className="cycle-history" key={period.id} onClick={() => selectHistory(period.start_date, 'calendar')}>
          <span>{when(period.start_date, language)}{period.end_date && <> – {when(period.end_date, language)}</>}</span><ChevronRight size={17} />
        </button>)}
        {recent.slice(0, 14).map(entry => <button type="button" className="cycle-history" key={entry.day} onClick={() => selectHistory(entry.day, 'diary')}>
          <span>{when(entry.day, language)}{entry.symptoms.length > 0 && <small>{entry.symptoms.join(' · ')}</small>}</span><ChevronRight size={17} />
        </button>)}
        {periods.length === 0 && entries.length === 0 && <p>{t.logPeriodHint}</p>}
      </section>}
      {tour && <Tour steps={pageSteps(t, 'cycle')} onDone={() => { guides.done('cycle'); setTour(false) }} />}
    </div>
  )

}

function CycleDiary({ day, existing, suggestion, showFertility, onSaved }: { day: string; existing?: CycleDay; suggestion?: Partial<CycleDayDraft>; showFertility: boolean; onSaved: (entry: CycleDay) => void }) {
  const { t, toast } = useApp()
  const [draft, setDraft] = useState<CycleDayDraft>(() => ({ ...EMPTY, ...existing }))
  const [symptom, setSymptom] = useState('')
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!suggestion) return
    setDraft(current => ({ ...current, ...suggestion, symptoms: [...new Set([...current.symptoms, ...(suggestion.symptoms ?? [])])].slice(0, 16) }))
  }, [suggestion])
  const moods = [t.cycleCalm, t.cycleLow, t.cycleAnxious, t.cycleIrritable, t.cycleHappy]
  const flow = { none: t.cycleNone, spotting: t.cycleSpotting, light: t.flowLight, medium: t.flowMedium, heavy: t.flowHeavy }
  const resultLabels = [t.cycleNegative, t.cyclePositive, t.cycleUnclear]
  const numbers = [
    ['energy', t.cycleEnergy, 1, 5, 1], ['sleep_hours', t.cycleSleep, 0, 24, .1],
    ['temperature_c', t.cycleTemperature, 30, 45, .01], ['weight_kg', t.cycleWeight, .01, 500, .01], ['water_ml', t.cycleWater, 0, 30000, 1],
  ] as const

  function addSymptom() {
    const label = symptom.trim()
    if (label && !draft.symptoms.includes(label) && draft.symptoms.length < 16) {
      setDraft({ ...draft, symptoms: [...draft.symptoms, label] })
    }
    setSymptom('')
  }

  async function save() {
    setSaving(true)
    try {
      const symptoms = [...new Set([...draft.symptoms, symptom.trim()].filter(Boolean))]
      onSaved(await api.saveCycleDay(day, { ...draft, symptoms }))
      setDraft(current => ({ ...current, symptoms }))
      setSymptom('')
      toast(t.saved)
    } catch {
      toast(t.networkProblem)
    } finally {
      setSaving(false)
    }
  }

  return <form className="cycle-diary" onSubmit={event => { event.preventDefault(); void save() }}>
    {suggestion && <p className="tiny" role="status">{t.cycleVoiceDraft}</p>}
    <label>{t.cycleSymptom}<input value={symptom} maxLength={60} onChange={event => setSymptom(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addSymptom() } }} /></label>
    <button type="button" className="btn sm soft" onClick={addSymptom} disabled={!symptom.trim() || draft.symptoms.length >= 16}>{t.cycleAddSymptom}</button>
    <div className="cycle-chips">{draft.symptoms.map(label => <button type="button" className="chip on" key={label} onClick={() => setDraft({ ...draft, symptoms: draft.symptoms.filter(item => item !== label) })}>{label} ×</button>)}</div>
    <div className="cycle-fields">
      <label>{t.cycleMood}<select value={draft.mood ?? ''} onChange={event => setDraft({ ...draft, mood: MOODS.find(mood => mood === event.target.value) ?? null })}>
        <option value="">—</option>{MOODS.map((item, index) => <option key={item} value={item}>{moods[index]}</option>)}
      </select></label>
      <label>{t.flow}<select value={draft.flow ?? ''} onChange={event => setDraft({ ...draft, flow: (event.target.value || null) as CycleDayDraft['flow'] })}>
        <option value="">—</option>{Object.entries(flow).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
      </select></label>
      <label>{t.pain}<input type="number" min={0} max={10} value={draft.pain ?? ''} onChange={event => setDraft({ ...draft, pain: event.target.value === '' ? null : Number(event.target.value) })} /></label>
    </div>
    <details className="cycle-diary-extra" open={Boolean(suggestion)}>
    <summary>{t.cycleMoreDetails}</summary>
    <div className="cycle-fields">
      {numbers.map(([key, label, min, max, step]) => <label key={key}>{label}<input type="number" min={min} max={max} step={step} value={draft[key] ?? ''} onChange={event => setDraft({ ...draft, [key]: event.target.value === '' ? null : Number(event.target.value) })} /></label>)}
    </div>
    <label>{t.cycleActivity}<input type="text" value={draft.activity} maxLength={200} onChange={event => setDraft({ ...draft, activity: event.target.value })} /></label>
    <label>{t.cycleMedicationTaken}<input type="text" value={draft.medication} maxLength={200} onChange={event => setDraft({ ...draft, medication: event.target.value })} /></label>
    {showFertility && <>
      <label>{t.cycleCervical}<input type="text" value={draft.cervical_observation} maxLength={200} onChange={event => setDraft({ ...draft, cervical_observation: event.target.value })} /></label>
      <div className="cycle-fields">{([['ovulation_test', t.cycleOvulationTest], ['pregnancy_test', t.cyclePregnancyTest]] as const).map(([key, label]) =>
        <label key={key}>{label}<select value={draft[key] ?? ''} onChange={event => setDraft({ ...draft, [key]: TEST_RESULTS.find(value => value === event.target.value) ?? null })}>
          <option value="">—</option>{TEST_RESULTS.map((value, index) => <option key={value} value={value}>{resultLabels[index]}</option>)}
        </select></label>,
      )}</div>
    </>}
    <label>{t.cycleNote}<textarea rows={3} maxLength={1000} value={draft.note} onChange={event => setDraft({ ...draft, note: event.target.value })} /></label>
    </details>
    <button type="submit" className="btn" disabled={saving || Boolean(symptom.trim() && draft.symptoms.length >= 16)}>{t.save}</button>
  </form>
}
