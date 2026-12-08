import { CalendarDays, ChartNoAxesCombined, ChevronLeft, ChevronRight, Droplet, HeartPulse, MessageCircle, NotebookPen, Plus } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CycleCheckIn, CycleHighlights, CycleMoodChart, CyclePeriodChart, CyclePregnancy, CycleTrend, cyclePhase } from '../components/CycleInsights'
import { TopBar } from '../components/TopBar'
import { Tour } from '../components/Tour'
import { api } from '../lib/api'
import { fmt } from '../lib/i18n'
import { locale, todayIso, when } from '../lib/format'
import { guides, pageSteps } from '../lib/guides'
import { read, write } from '../lib/storage'
import type { CycleDay, CycleDayDraft, CyclePanel, Period, UiAction } from '../lib/types'
import { useApp } from '../state'
import '../styles/cycle.css'

export type CycleRequest = Extract<UiAction, { type: 'open_period_log' | 'open_cycle_view' }>

const FLOWS = ['light', 'medium', 'heavy'] as const
const PANELS = ['calendar', 'patterns'] as const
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

export function Cycle({ requested, onRequestShown }: { requested: CycleRequest | null; onRequestShown: (ok?: boolean) => void }) {
  const { t, home, language, refresh, toast, setProfile, setCycleView, open, go } = useApp()
  const today = todayIso()
  const [day, setDay] = useState(today)
  const [month, setMonth] = useState(() => shiftMonth(today, 0))
  const [panel, setPanel] = useState<CyclePanel>('calendar')
  const [tour, setTour] = useState(false)
  const [showFertility, setShowFertility] = useState(() => read('cr.cycle.fertility', true))
  const [startsMonday, setStartsMonday] = useState(() => read('cr.cycle.monday', true))
  const [metric, setMetric] = useState<(typeof CHART_METRICS)[number]>('pain')
  const [voiceDraft, setVoiceDraft] = useState<{ day: string; values: Partial<CycleDayDraft>; removeSymptom?: string } | null>(null)
  const [sampleCount, setSampleCount] = useState<number>()
  const [sample, setSample] = useState<Awaited<ReturnType<typeof api.cycleSample>>['entries']>([])
  const [samplePreview, setSamplePreview] = useState<typeof sample>([])
  const [sampleBusy, setSampleBusy] = useState(false)
  const [sampleFailed, setSampleFailed] = useState(false)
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
  const screen = useRef<HTMLDivElement>(null)
  const submitted = useRef<CycleRequest | null>(null)
  const [periodRecord, setPeriodRecord] = useState<Period | undefined>()
  const cycle = home?.cycle
  const stage = home?.profile.cycle_stage ?? 'tracking'
  const [periodAlert, setPeriodAlert] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')
  const fertility = stage !== 'menopause' && showFertility && !home?.profile.pregnant && cycle && cycle.logged >= 3 && !cycle.irregular ? cycle.fertile_window : undefined
  const forecastDate = home?.profile.pregnant || stage === 'menopause' ? undefined : cycle?.next_start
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
    api.cycleSample().then(result => { if (current) setSample(result.entries) }).catch(() => undefined)
    api.cycleDays().then(list => { if (current) setEntries(list) })
      .catch(() => { if (current) setFailed(true) })
      .finally(() => { if (current) setLoaded(true) })
    return () => { current = false }
  }, [])

  useEffect(() => {
    if (!sampleCount) return
    let current = true
    api.cycleSample(sampleCount)
      .then(result => { if (current) setSamplePreview(result.entries) })
      .catch(() => { if (current) setSampleFailed(true) })
    return () => { current = false }
  }, [sampleCount])

  useLayoutEffect(() => { setCycleView(panel, day, editing) }, [panel, day, editing, setCycleView])
  useEffect(() => () => setCycleView(), [setCycleView])

  const refreshed = useRef<CycleRequest | null>(null)
  useEffect(() => {
    if (!requested || refreshed.current === requested) return
    refreshed.current = requested
    void refresh().catch(() => undefined)
  }, [requested, refresh])

  useEffect(() => {
    if (!requested) return
    if (requested.type === 'open_cycle_view' && requested.sample_days) {
      if (sampleCount !== requested.sample_days) setSamplePreview([])
      setSampleCount(requested.sample_days)
      setPanel('diary')
      setEditing(false)
      setSampleFailed(false)
      onRequestShown()
      return
    }
    if (requested.type === 'open_period_log') {
      const target = requested.day && requested.day <= today ? requested.day : day
      const existing = periods.find(period => target >= period.start_date && target <= (period.end_date ?? period.start_date))
      setPanel('calendar')
      if (!editing || requested.day) {
        setPeriodRecord(existing)
        setPeriodStart(existing?.start_date ?? (target > today ? today : target))
        setPeriodEnd(requested.end ?? existing?.end_date ?? '')
        setPeriodFlow(requested.flow ?? FLOWS.find(flow => flow === existing?.flow) ?? null)
        setPeriodPain(requested.pain ?? existing?.pain ?? null)
      } else {
        if (requested.end) setPeriodEnd(requested.end)
        if (requested.flow) setPeriodFlow(requested.flow)
        if (requested.pain != null) setPeriodPain(requested.pain)
      }
      if (requested.day) {
        setDay(target)
        setMonth(shiftMonth(target, 0))
      }
      setEditing(true)
    } else if (requested.submit) {
      if (submitted.current === requested) return
      if ((panel === 'diary' && !loaded) || (sampleCount && samplePreview.length < sampleCount && !sampleFailed)) return
      const form = screen.current?.querySelector<HTMLFormElement>(sampleCount ? '.cycle-sample-form' : editing ? '.cycle-period-form' : '.cycle-diary')
      const submit = form?.querySelector<HTMLButtonElement>('button[type="submit"]')
      if ((requested.day && requested.day !== day) || !form || !submit || submit.disabled || !form.reportValidity()) {
        toast(t.actionContextChanged)
        onRequestShown(false)
        return
      }
      submitted.current = requested
      form.requestSubmit(submit)
      return
    } else {
      setEditing(false)
      setPanel(requested.draft || requested.remove_symptom ? 'diary' : requested.panel ?? 'calendar')
      if (requested.month) moveMonth(requested.month === 'next' ? 1 : -1)
      if (requested.day && requested.day.length === 10 && !Number.isNaN(dayDate(requested.day).getTime())) pick(requested.day)
      if (requested.draft || requested.remove_symptom) {
        const target = requested.day ?? day
        setVoiceDraft(previous => {
          const prior = (previous?.day === target ? previous.values.symptoms : undefined)
            ?? entries.find(entry => entry.day === target)?.symptoms ?? []
          const values = { ...(previous?.day === target ? previous.values : undefined), ...requested.draft }
          if (requested.remove_symptom) values.symptoms = (values.symptoms ?? prior)
            .filter(symptom => symptom.toLowerCase() !== requested.remove_symptom)
          return { day: target, values, removeSymptom: requested.remove_symptom ?? undefined }
        })
      }
    }
    onRequestShown()
  }, [requested, onRequestShown, day, today, month, periods, editing, loaded, panel, sampleCount, samplePreview.length, sampleFailed, entries, t.actionContextChanged, toast])

  useEffect(() => {
    if (editing && panel === 'calendar') {
      log.current?.focus({ preventScroll: true })
      log.current?.scrollIntoView({ block: 'start' })
    }
  }, [editing, panel])

  function switchView(next: CyclePanel) {
    setCycleView(next, day)
    setEditing(false)
    setPanel(next)
    if (screen.current && screen.current.getBoundingClientRect().top < 0) screen.current.scrollIntoView({ block: 'start' })
  }

  function pick(date: string) {
    setCycleView(panel, date)
    setDay(date)
    setMonth(shiftMonth(date, 0))
    setEditing(false)
  }

  function moveMonth(direction: number) {
    pick(shiftMonth(month, direction))
  }

  function openPeriod(period?: Period) {
    setCycleView('calendar', day, true)
    setPeriodRecord(period)
    setEditing(true)
    setPeriodStart(period?.start_date ?? (day > today ? today : day))
    setPeriodEnd(period?.end_date ?? '')
    setPeriodFlow(FLOWS.find(flow => flow === period?.flow) ?? null)
    setPeriodPain(period?.pain ?? null)
  }

  function reportSave(ok: boolean) {
    if (requested && submitted.current === requested) {
      submitted.current = null
      onRequestShown(ok)
    }
  }

  async function savePeriod() {
    setSaving(true)
    try {
      await api.logPeriod({ start_date: periodStart, end_date: periodEnd || null, flow: periodFlow, pain: periodPain })
      reportSave(true)
      await refresh()
      pick(periodStart)
      toast(t.saved)
    } catch {
      reportSave(false)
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
    <div className="page cycle-page" data-panel={panel} ref={screen}>
      <header className="cycle-fixed-head">
      <TopBar right={<button type="button" className="icon-btn cycle-help" aria-label={t.openChat} onClick={() => open({ kind: 'chat' })}><MessageCircle size={20} /></button>} />
      <h1 className="display cycle-title" data-tour="page">{t.cycleTitle}</h1>
      <nav className="cycle-tabs" data-tour="cycle-tabs" aria-label={t.toolCycle}>
        {PANELS.map(item => {
          const Icon = item === 'calendar' ? CalendarDays : ChartNoAxesCombined
          return <button type="button" key={item} aria-pressed={panel === item} onClick={() => switchView(item)}><Icon size={17} />{labels[item]}</button>
        })}
      </nav>
      </header>
      <section className="cycle-support">
        <label className="workspace-field">{t.cycleStageLabel}
          <select value={stage} onChange={async event => {
            try {
              setProfile(await api.updateMe({ cycle_stage: event.target.value as typeof stage }))
              await refresh()
            } catch { toast(t.networkProblem) }
          }}>
            <option value="tracking">{t.toolCycle}</option>
            <option value="perimenopause">{t.cyclePerimenopause}</option>
            <option value="menopause">{t.cycleMenopause}</option>
          </select>
        </label>
        {stage !== 'tracking' && <p>{t.cycleStageSupport}</p>}
        {cycle?.irregular && stage !== 'menopause' && <p>{t.cycleIrregularSupport}</p>}
        {forecastDate && forecastDate > today && <div className="stack">
          <span>{fmt(t.cycleNextEstimate, { date: forecastDate })}</span>
          <small>{t.cyclePeriodKit}</small>
          <button className="btn ghost sm" type="button" disabled={periodAlert === 'busy' || periodAlert === 'done'} onClick={async () => {
            setPeriodAlert('busy')
            const earlier = dayDate(forecastDate)
            earlier.setUTCDate(earlier.getUTCDate() - 1)
            const reminderDay = iso(earlier) > today ? iso(earlier) : forecastDate
            try {
              await api.addReminder({ title: t.cyclePeriodKit, day: reminderDay, time: '09:00' })
              setPeriodAlert('done')
              void refresh().catch(() => undefined)
            } catch { setPeriodAlert('error') }
          }}>{t.cycleSetAlert}</button>
          {periodAlert === 'done' && <div className="cycle-success" role="status">
            <strong>{t.reminderCreated}</strong><button className="link" onClick={() => go('reminders')}>{t.toolReminders}</button>
          </div>}
          {periodAlert === 'error' && <small role="alert">{t.networkProblem}</small>}
        </div>}
      </section>
      {(sampleCount || sample.length > 0) && <section className="card stack" aria-label={t.sampleDiaryTitle}>
        <h2>{t.sampleDiaryTitle}</h2>
        <p>{t.sampleDiaryPrivacy}</p>
        {sampleCount && <form className="row cycle-sample-form" onSubmit={async event => {
            event.preventDefault()
            if (sampleBusy || samplePreview.length !== sampleCount) return
            setSampleBusy(true)
            setSampleFailed(false)
            try {
              const result = await api.saveCycleSample(sampleCount)
              setSample(result.entries)
              setSampleCount(undefined)
              reportSave(true)
              toast(t.saved)
            } catch { reportSave(false); setSampleFailed(true) }
            finally { setSampleBusy(false) }
          }}>
          <strong>{sampleCount} {t.sampleDiaryDays}</strong>
          <button type="submit" className="btn" disabled={sampleBusy || samplePreview.length !== sampleCount}>{sampleBusy ? t.statusThinking : t.save}</button>
          <button type="button" className="btn ghost" disabled={sampleBusy} onClick={() => setSampleCount(undefined)}>{t.back}</button>
        </form>}
        {sampleFailed && <p role="alert">{t.networkProblem}</p>}
        {(sampleCount ? samplePreview : sample).length > 0 && <details key={sampleCount ? 'preview' : 'saved'} open={Boolean(sampleCount)}>
          <summary>{sampleCount ? t.review : t.saved} · {(sampleCount ? samplePreview : sample).length} {t.sampleDiaryDays}</summary>
          <ol className="cycle-sample-rows">{(sampleCount ? samplePreview : sample).map(item => <li key={item.day}>{item.day} · {t.pain} {item.pain}/10 · {t.cycleSleep} {item.sleep_hours} h</li>)}</ol>
        </details>}
      </section>}
      {panel === 'calendar' && <>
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
        {editing ? <form className="cycle-selected cycle-period-form private" data-tour="cycle-log" onSubmit={event => { event.preventDefault(); void savePeriod() }}>
          <div className="row"><h2 ref={log} tabIndex={-1} className="grow">{periodRecord ? t.cycleEditPeriod : t.logPeriod}</h2><button type="button" className="btn ghost sm" onClick={() => setEditing(false)}>{t.back}</button></div>
          <label>{t.startDate}<input type="date" value={periodStart} required max={today} disabled={Boolean(periodRecord)} onChange={event => setPeriodStart(event.target.value)} /></label>
          <label>{t.cycleEndDate}<input type="date" value={periodEnd} min={periodStart} max={today} onChange={event => setPeriodEnd(event.target.value)} /></label>
          <details className="cycle-diary-extra" open={periodFlow != null || periodPain != null}>
            <summary>{t.cycleMoreDetails}</summary>
            <div className="cycle-fields">
              <label>{t.flow}<select value={periodFlow ?? ''} onChange={event => setPeriodFlow(FLOWS.find(flow => flow === event.target.value) ?? null)}>
                <option value="">—</option>{FLOWS.map(flow => <option value={flow} key={flow}>{flowLabels[flow]}</option>)}
              </select></label>
              <label>{t.pain}<input type="number" min="0" max="10" value={periodPain ?? ''} onChange={event => setPeriodPain(event.target.value === '' ? null : Number(event.target.value))} /></label>
            </div>
          </details>
          <button type="submit" className="btn" disabled={saving || !periodStart || Boolean(periodEnd && (periodEnd < periodStart || periodEnd > today))}>{t.save}</button>
        </form> : <section className="cycle-selected cycle-day-card private">
          <div className="row">
            <div className="grow"><h2>{when(day, language)}</h2>
              {(selectedPeriod || forecastDate === day) && <small>{selectedPeriod ? t.periodLegend : t.cycleEstimate}</small>}
            </div>
            {day !== today && <button type="button" className="btn sm ghost" onClick={() => pick(today)}>{t.cycleToday}</button>}
          </div>
          {day <= today && <div className="cycle-actions">
            <button type="button" className="btn sm" data-tour="cycle-log-button" onClick={() => openPeriod(selectedPeriod)}>{selectedPeriod ? <Droplet size={16} /> : <Plus size={17} />}{selectedPeriod ? t.cycleEditPeriod : t.logPeriod}</button>
            <button type="button" className="btn sm ghost" onClick={() => switchView('diary')}><NotebookPen size={16} />{t.cycleDiary}</button>
          </div>}
        </section>}
        {!editing && <>
          <button type="button" className="cycle-insight-link" onClick={() => { pick(today); switchView('checkin') }}><HeartPulse size={18} /><span>{t.firstTaskLate}</span><ChevronRight size={16} /></button>
          <CycleHighlights day={day} period={selectedPeriod} preceding={home?.profile.pregnant ? undefined : precedingPeriod} phase={phase} />
          <details className="cycle-options">
            <summary>{t.cycleHealthViews}</summary>
            <button type="button" className="cycle-insight-link" onClick={() => switchView('checkin')}><span>{t.cycleCheckIn}</span><ChevronRight size={16} /></button>
            <button type="button" className="cycle-insight-link" onClick={() => switchView('pregnancy')}><span>{t.cyclePregnancy}</span><ChevronRight size={16} /></button>
          </details>
        </>}
        <details className="cycle-options">
          <summary>{t.cycleCalendarOptions}</summary>
          <button type="button" className="cycle-insight-link" onClick={() => setTour(true)}><span>{t.cycleTour}</span><ChevronRight size={16} /></button>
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
        <h2>{t.cycleDiary}</h2>
        <label>{t.cycleSelectedDate}<input type="date" value={day} max={today} onChange={event => { if (event.target.value) pick(event.target.value) }} /></label>
        {day <= today && loaded && !failed && <CycleDiary key={day} day={day} existing={dayEntry}
          suggestion={voiceDraft?.day === day ? voiceDraft.values : undefined} removeSymptom={voiceDraft?.day === day ? voiceDraft.removeSymptom : undefined} showFertility={showFertility}
          onSaveResult={reportSave} onSaved={entry => { setEntries(current => [...current.filter(item => item.day !== entry.day), entry]); setVoiceDraft(null) }} />}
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

function CycleDiary({ day, existing, suggestion, removeSymptom, showFertility, onSaved, onSaveResult }: { day: string; existing?: CycleDay; suggestion?: Partial<CycleDayDraft>; removeSymptom?: string; showFertility: boolean; onSaved: (entry: CycleDay) => void; onSaveResult: (ok: boolean) => void }) {
  const { t, toast } = useApp()
  const applySuggestion = (current: CycleDayDraft): CycleDayDraft => ({
    ...current,
    ...suggestion,
    symptoms: [...new Set([...current.symptoms, ...(suggestion?.symptoms ?? [])])]
      .filter(value => value.toLowerCase() !== removeSymptom).slice(0, 16),
  })
  const [edit, setEdit] = useState(() => ({
    value: applySuggestion({ ...EMPTY, ...existing }),
    suggestion,
    removeSymptom,
  }))
  const changed = Boolean(suggestion) && (edit.suggestion !== suggestion || edit.removeSymptom !== removeSymptom)
  const draft = changed ? applySuggestion(edit.value) : edit.value
  const setDraft = (update: CycleDayDraft | ((current: CycleDayDraft) => CycleDayDraft)) => {
    setEdit({ value: typeof update === 'function' ? update(draft) : update, suggestion, removeSymptom })
  }
  const [symptom, setSymptom] = useState('')
  const [saving, setSaving] = useState(false)
  useLayoutEffect(() => {
    if (changed) setEdit({ value: draft, suggestion, removeSymptom })
  }, [changed, draft, suggestion, removeSymptom])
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
      onSaveResult(true)
      toast(t.saved)
    } catch {
      onSaveResult(false)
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
