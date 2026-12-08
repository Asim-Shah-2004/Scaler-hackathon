import { Activity, Flame, Timer, Scale, Footprints, HeartPulse, Moon, RefreshCw, Watch } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { PageHead, TopBar } from '../components/TopBar'
import { healthBridge, watchState, type WatchReading } from '../lib/coros'
import { fmt } from '../lib/i18n'
import { locale } from '../lib/format'
import { read, write } from '../lib/storage'
import { useApp } from '../state'
import '../styles/watch.css'

export function WatchData() {
  const { profile, t, language } = useApp()
  const key = `cr.watch.enabled.${profile?.id ?? ''}`
  const [optIn, setOptIn] = useState(() => read(key, false))
  const enabled = useRef(optIn)
  const [reading, setReading] = useState<WatchReading>()
  const [busy, setBusy] = useState(Boolean(healthBridge))
  const [failed, setFailed] = useState(false)
  const generation = useRef(0)
  const asking = useRef(false)

  const refresh = useCallback(async (canRead: boolean, request = false) => {
    if (!healthBridge || asking.current) return
    asking.current = request
    const job = ++generation.current
    setBusy(true)
    setFailed(false)
    try {
      const current = request ? await healthBridge.connect() : await healthBridge.status()
      const allowed = current.stepsAllowed || current.sleepAllowed || current.heartAllowed || current.extendedAllowed
      if (job !== generation.current) return
      if (request && allowed) {
        write(key, true)
        enabled.current = true
        setOptIn(true)
      }
      setReading(current)
      if (allowed && (canRead || request)) {
        const result = await healthBridge.read()
        if (job === generation.current) setReading(result)
      }
    } catch {
      if (job === generation.current) {
        setReading(undefined)
        setFailed(true)
      }
    } finally {
      if (request) asking.current = false
      if (job === generation.current) setBusy(false)
    }
  }, [key])

  useEffect(() => {
    const visible = () => { if (!document.hidden) void refresh(enabled.current) }
    visible()
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('focus', visible)
    return () => {
      generation.current++
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('focus', visible)
    }
  }, [refresh])

  const state = reading ? watchState(reading, optIn) : undefined
  const labels = {
    unavailable: t.watchUpdateAndroid,
    needsPermission: t.watchNotConnected,
    receiving: t.watchReceived,
    waitingForCoros: t.watchNoRecords,
    error: t.watchReadError,
  }
  const display = new Intl.NumberFormat(locale(language))
  const sleep = reading?.sleepMinutes == null ? undefined : fmt(t.watchSleepDuration, {
    h: display.format(Math.floor(reading.sleepMinutes / 60)), m: display.format(reading.sleepMinutes % 60),
  })
  const sleepDate = reading?.sleepEndedAt && new Intl.DateTimeFormat(locale(language), { dateStyle: 'medium' }).format(new Date(reading.sleepEndedAt))
  const anyGranted = Boolean(reading?.stepsAllowed || reading?.sleepAllowed || reading?.heartAllowed || reading?.extendedAllowed)
  const allGranted = Boolean(reading?.stepsAllowed && reading?.sleepAllowed && reading?.heartAllowed &&
    (!reading.extendedAvailable || (reading.activityAllowed && reading.vitalsAllowed)))
  const metrics = [
    { name: t.watchStepsToday, icon: Footprints, allowed: reading?.stepsAllowed, value: reading?.stepsToday != null ? display.format(reading.stepsToday) : undefined, error: reading?.stepsError },
    { name: t.watchLatestSleep, icon: Moon, allowed: reading?.sleepAllowed, value: sleep, detail: sleepDate || undefined, error: reading?.sleepError },
    { name: t.watchHeartAverage, icon: HeartPulse, allowed: reading?.heartAllowed, value: reading?.heartWeekAverage != null ? `${display.format(reading.heartWeekAverage)} bpm` : undefined, error: reading?.heartWeekAverageError },
  ]

  const moreMetrics = [
    { name: t.watchActiveCalories, icon: Flame, value: reading?.activeCalories, unit: 'kcal' },
    { name: t.watchExercise, icon: Timer, value: reading?.exerciseMinutes, unit: 'min' },
    { name: t.watchResting, icon: HeartPulse, value: reading?.restingHeart, unit: 'bpm' },
    { name: t.watchHrv, icon: Activity, value: reading?.hrv, unit: 'ms' },
    { name: t.watchWeight, icon: Scale, value: reading?.weight, unit: 'kg' },
  ]
  return <div className="page watch-page">
    <TopBar />
    <PageHead title={t.watchData} />
    <section className="watch-card">
      <span className="watch-symbol"><Watch size={27} /></span>
      <div className="grow"><h2 translate="no">COROS</h2>
        <p role="status">{!healthBridge ? t.watchAndroidApp : failed ? t.watchReadError : busy ? t.watchChecking : state && labels[state]}</p>
      </div>
    </section>
    {healthBridge && reading?.available && <div className="watch-actions">
      {(!optIn || !allGranted) && <button className="btn" disabled={busy} onClick={() => void refresh(true, true)}>{t.watchConnect}</button>}
      {optIn && <button className="btn ghost" disabled={busy} onClick={() => void refresh(true)}><RefreshCw size={16} />{t.refresh}</button>}
      <button className="link" type="button" onClick={() => void healthBridge?.openSettings().catch(() => setFailed(true))}>{t.watchManageAccess}</button>
    </div>}
    {healthBridge && failed && !reading && <button className="btn ghost" onClick={() => void refresh(optIn)}>{t.retry}</button>}
    {!healthBridge && <a className="btn" href="https://storage.googleapis.com/carerelay-releases/carerelay-latest.apk">{t.watchGetApp}</a>}
    {optIn && anyGranted && <section className="watch-metrics private" aria-label={t.watchData}>
      {metrics.map(({ name, icon: Icon, value, detail, allowed, error }) => <div className="watch-metric" key={name}>
        <Icon size={21} aria-hidden /><div className="grow"><h3>{name}</h3>{detail && <small>{detail}</small>}</div>
        <strong>{value ?? (busy ? '…' : error ? t.watchReadError : allowed ? t.watchMetricEmpty : t.watchMetricPermission)}</strong>
      </div>)}
    </section>}
    {optIn && reading?.extendedAvailable && <section className="watch-vitals private" aria-label={t.watchMoreReadings}>
      <h2>{t.watchMoreReadings}</h2>
      <div className="watch-vitals-grid">
        {moreMetrics.map(({ name, icon: Icon, value, unit }) => <article key={name}>
          <Icon size={21} aria-hidden />
          <small>{name}</small>
          <strong>{value == null ? t.watchMetricEmpty : `${display.format(value)} ${unit}`}</strong>
        </article>)}
      </div>
      <small>{t.watchSourceLimit}</small>
    </section>}
    <section className="watch-help">
      <h2><Activity size={18} /> {t.watchHowTo}</h2>
      <p>{t.watchInstructions}</p>
      <p>{t.watchPrivately}</p>
    </section>
  </div>
}
