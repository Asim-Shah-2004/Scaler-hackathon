import { ArrowLeft, ArrowRight, Crosshair, ExternalLink, MapPin, Phone, Search } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, api } from '../lib/api'
import { fmt } from '../lib/i18n'
import { specialty as specialtyName } from '../lib/labels'
import { useVoiceSession } from '../lib/voiceSession'
import type { ProviderDetails, ProviderListing, ProviderSpecialty } from '../lib/types'
import { useApp } from '../state'
import { ProviderMap } from './ProviderMap'

const specialties: ProviderSpecialty[] = ['gynaecology', 'obstetrics', 'endocrinology', 'fertility', 'mental_health', 'nutrition', 'general']

export function ProviderSearch({ request, directory = 'doctor' }: { directory?: 'doctor' | 'clinic'; request: { city?: string | null; specialty?: ProviderSpecialty; providerIndex?: number } | null }) {
  const { t, profile, config } = useApp()
  const { convo: { phase, speakText }, active } = useVoiceSession()
  const profileCity = profile?.city ?? ''
  const [city, setCity] = useState(profileCity)
  const [specialty, setSpecialty] = useState<ProviderSpecialty>('gynaecology')
  const [results, setResults] = useState<ProviderListing[]>([])
  const [shortlist, setShortlist] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [details, setDetails] = useState<ProviderDetails>()
  const [detailsFailed, setDetailsFailed] = useState(false)
  const [status, setStatus] = useState<'idle' | 'locating' | 'location-denied' | 'searching' | 'ready' | 'unavailable' | 'error'>('idle')
  const cityField = useRef<HTMLInputElement>(null)
  const searchJob = useRef<AbortController | null>(null)
  const searchGeneration = useRef(0)
  const spoken = useRef('')
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const opening = useRef<typeof request>(null)
  const current = results[index]

  const search = useCallback(async (location: string | { lat: number; lon: number }, kind: ProviderSpecialty) => {
    if (typeof location === 'string' && location.trim().length < 2) return
    searchGeneration.current += 1
    searchJob.current?.abort()
    const controller = new AbortController()
    searchJob.current = controller
    spoken.current = ''
    setStatus('searching')
    setResults([])
    setShortlist([])
    setIndex(0)
    setExpanded(false)
    try {
      const found = await api.searchProviders(typeof location === 'string' ? { city: location.trim() } : location, kind, controller.signal, directory)
      if (controller.signal.aborted) return
      setResults(found)
      setStatus('ready')
    } catch (error) {
      if (controller.signal.aborted) return
      setStatus(error instanceof ApiError && error.status === 503 ? 'unavailable' : 'error')
    }
  }, [directory])

  useEffect(() => () => {
    searchGeneration.current += 1
    searchJob.current?.abort()
  }, [])

  useEffect(() => {
    if (!request || request === opening.current) return
    opening.current = request
    if (request.providerIndex !== undefined) {
      const selected = request.providerIndex === -1 ? index : request.providerIndex
      if (results[selected]) {
        setIndex(selected)
        setExpanded(true)
      }
      return
    }
    const kind = request.specialty ?? 'gynaecology'
    setSpecialty(kind)
    const location = request.city ?? profileCity
    if (location) {
      setCity(location)
      void search(location, kind)
    }
  }, [index, profileCity, request, results, search])

  useEffect(() => {
    if (!expanded || !current) return
    const controller = new AbortController()
    setDetails(undefined)
    setDetailsFailed(false)
    void api.providerDetails(current.id, controller.signal).then(value => {
      if (!controller.signal.aborted) setDetails(value)
    }).catch(() => { if (!controller.signal.aborted) setDetailsFailed(true) })
    return () => controller.abort()
  }, [current, expanded])

  const selectPin = useCallback((id: string) => {
    const selected = results.findIndex(item => item.id === id)
    if (selected >= 0) {
      setIndex(selected)
      setExpanded(true)
    }
  }, [results])

  const useLocation = () => {
    const generation = ++searchGeneration.current
    searchJob.current?.abort()
    spoken.current = ''
    setStatus('locating')
    setResults([])
    setShortlist([])
    setExpanded(false)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (generation === searchGeneration.current) void search({ lat: coords.latitude, lon: coords.longitude }, specialty)
      },
      () => {
        if (generation !== searchGeneration.current) return
        setStatus('location-denied')
        cityField.current?.focus()
      }, { timeout: 8000 },
    )
  }

  const statusText = status === 'location-denied' ? t.locationTypeInstead : status === 'locating' ? t.providerLocating : status === 'searching' ? t.providerSearching
    : status === 'unavailable' ? t.providerUnavailable : status === 'error' ? t.networkProblem
      : status === 'ready' ? results.length ? fmt(t.providerFound, { n: results.length }) : t.providerNoResults : ''
  useEffect(() => {
    if (!active || !config?.voice.tts || phase !== 'idle' || !statusText || spoken.current === statusText) return
    spoken.current = statusText
    void speakText(statusText).catch(() => undefined)
  }, [active, config?.voice.tts, phase, speakText, statusText])

  return (
    <section className="provider-studio" data-directory={directory}>
      {directory === 'doctor' && <p className="body">{t.findDoctorIntro}</p>}
      <form className="provider-toolbar" onSubmit={event => { event.preventDefault(); void search(city, specialty) }}>
        <label className="workspace-field">
          {t.providerLocation}
          <input ref={cityField} value={city} onChange={event => setCity(event.target.value)} maxLength={75} autoComplete="address-level2" />
        </label>
        <label className="workspace-field">
          {t.providerSpecialty}
          <select value={specialty} onChange={event => setSpecialty(event.target.value as ProviderSpecialty)}>
            {specialties.map(kind => <option value={kind} key={kind}>{specialtyName(t, kind)}</option>)}
          </select>
        </label>
        <div className="workspace-actions">
          <button className="btn" type="submit" disabled={city.trim().length < 2}><Search size={17} />{t.providerSearch}</button>
          {navigator.geolocation && <button type="button" className="btn ghost" onClick={useLocation}><Crosshair size={17} />{t.useLocation}</button>}
        </div>
      </form>
      <div role="status" className="provider-status">{statusText}</div>
      {(status === 'searching' || status === 'locating') && <div className="provider-radar" aria-hidden><span /><i /><i /><i /></div>}
      {results.length > 0 && <div className="provider-results">
        <div className="doctor-results-grid">
          {results.map((entry, position) => <button type="button" className={`doctor-tile ${directory === 'clinic' ? 'clinic-card' : ''}`} key={entry.id}
            aria-pressed={position === index} onClick={() => selectPin(entry.id)} data-colour={position % 3}>
            <div className="doctor-tile-photo">
              <img src={`${import.meta.env.BASE_URL}discover/${directory}.webp`} width="320" height="215" alt="" loading="lazy" />
              {directory === 'doctor' ? <span aria-hidden>{entry.name.replace(/^dr\.?\s+/i, '').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('')}</span> : <small className="provider-illustration">{t.clinicIllustration}</small>}
            </div>
            <div className="doctor-tile-copy">
              <small>{specialtyName(t, specialty)}</small><strong>{entry.name}</strong>
              {entry.address && <span>{entry.address}</span>}
            </div>
          </button>)}
        </div>
        {current && <article className="provider-result" key={current.id} onPointerDown={event => {
          if (!(event.target instanceof Element) || event.target.closest('button, a')) return
          touchStart.current = { x: event.clientX, y: event.clientY }
        }} onPointerCancel={() => { touchStart.current = null }} onPointerUp={event => {
          const start = touchStart.current
          touchStart.current = null
          if (!start) return
          const delta = event.clientX - start.x
          if (Math.abs(delta) <= 50 || Math.abs(delta) <= Math.abs(event.clientY - start.y)) return
          if (delta > 0) setShortlist(items => items.includes(current.id) || items.length === 2 ? items : [...items, current.id])
          setIndex(next => Math.min(next + 1, results.length - 1))
          setExpanded(false)
        }}>
          <small>{index + 1} / {results.length}</small>
          <h2>{current.name}</h2>
          {current.address && <p><MapPin size={16} /> {current.address}</p>}
          <div className="workspace-actions">
            <button className="btn sm" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>{t.providerDetails}</button>
            {current.maps_url && <a className="btn sm ghost" href={current.maps_url} target="_blank" rel="noreferrer">{t.providerOpenMaps} <ExternalLink size={14} /></a>}
          </div>
          {expanded && <div className="provider-detail" aria-live="polite">
            {!details && <span>{detailsFailed ? t.providerUnavailable : t.statusThinking}</span>}
            {details?.phone && <a href={'tel:' + details.phone.replace(/[^+\d]/g, '')}><Phone size={15} /> {details.phone}</a>}
            {details?.website && <a href={details.website} target="_blank" rel="noreferrer"><ExternalLink size={15} /> {t.providerWebsite}</a>}
            {!!details?.hours?.length && <ul aria-label={t.providerHours}>{details.hours.map(day => <li key={day}>{day}</li>)}</ul>}
            {details?.wheelchair_entrance && <p>{t.providerAccessible}</p>}
            <small>{t.providerListingOnly}</small>
          </div>}
          <div className="provider-controls">
            <button className="icon-btn" type="button" disabled={index === 0} aria-label={t.back} onClick={() => { setIndex(index - 1); setExpanded(false) }}><ArrowLeft size={19} /></button>
            <button className="btn sm ghost" type="button" aria-pressed={shortlist.includes(current.id)}
              disabled={shortlist.length === 2 && !shortlist.includes(current.id)}
              onClick={() => setShortlist(items => items.includes(current.id) ? items.filter(id => id !== current.id) : [...items, current.id])}>{t.providerShortlist}</button>
            <button className="icon-btn" type="button" disabled={index === results.length - 1} aria-label={t.providerSkip} onClick={() => { setIndex(index + 1); setExpanded(false) }}><ArrowRight size={19} /></button>
          </div>
        </article>}
        <ProviderMap entries={results} current={current} onSelect={selectPin} />
        {shortlist.length > 0 && <div className="provider-shortlist" aria-label={t.providerShortlist}>
          {results.filter(entry => shortlist.includes(entry.id)).map(entry => <button key={entry.id} type="button" onClick={() => selectPin(entry.id)}>{entry.name}<ArrowRight size={16} /></button>)}
        </div>}
        <small translate="no">Google Maps</small>
      </div>}
    </section>
  )
}
