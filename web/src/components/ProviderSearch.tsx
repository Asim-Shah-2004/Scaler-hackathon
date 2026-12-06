import { ArrowRight, Bookmark, Crosshair, ExternalLink, MapPin, Phone, Search, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, api } from '../lib/api'
import { fmt } from '../lib/i18n'
import { specialty as specialtyName } from '../lib/labels'
import { useVoiceSession } from '../lib/voiceSession'
import type { ProviderDetails, ProviderListing, ProviderSpecialty } from '../lib/types'
import { useApp } from '../state'
import { Sheet } from './Sheet'
import { ProviderMap } from './ProviderMap'

const specialties: ProviderSpecialty[] = ['gynaecology', 'obstetrics', 'endocrinology', 'fertility', 'mental_health', 'nutrition', 'general']

function directoryArtwork(entries: ProviderListing[], directory: 'doctor' | 'clinic') {
  const used = new Set<number>()
  return entries.map(entry => {
    const hash = Array.from(entry.id).reduce((value, character) => Math.imul(value, 31) + character.charCodeAt(0), 0)
    let slot = (hash >>> 0) % 12
    while (used.has(slot) && used.size < 12) slot = (slot + 1) % 12
    used.add(slot)
    return `${import.meta.env.BASE_URL}discover/${directory}-${slot + 1}.webp`
  })
}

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
  const [lookup, setLookup] = useState<{ id: string; details?: ProviderDetails; failed?: boolean }>()
  const [status, setStatus] = useState<'idle' | 'locating' | 'location-denied' | 'searching' | 'ready' | 'unavailable' | 'error'>('idle')
  const cityField = useRef<HTMLInputElement>(null)
  const searchJob = useRef<AbortController | null>(null)
  const searchGeneration = useRef(0)
  const spoken = useRef('')
  const opening = useRef<typeof request>(null)
  const current = results[index]
  const details = current && lookup?.id === current.id ? lookup.details : undefined
  const detailsFailed = current && lookup?.id === current.id && lookup.failed
  const artwork = useMemo(() => directoryArtwork(results, directory), [directory, results])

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
    setLookup(undefined)
    void api.providerDetails(current.id, controller.signal).then(value => {
      if (!controller.signal.aborted) setLookup({ id: current.id, details: value })
    }).catch(() => { if (!controller.signal.aborted) setLookup({ id: current.id, failed: true }) })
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
        <div className="provider-map-top">
          <ProviderMap entries={results} current={current} onSelect={selectPin} />
        </div>
        <div className="provider-directory-list">
          <p className="provider-directory-credit">{t.clinicIllustration} · <span translate="no">Google Maps</span></p>
          {results.map((entry, position) => <button type="button" className="provider-directory-row" key={entry.id}
            aria-haspopup="dialog" aria-expanded={expanded && position === index} onClick={() => selectPin(entry.id)}>
            <img src={artwork[position]} width="112" height="84" alt="" loading={position > 2 ? 'lazy' : 'eager'} />
            <strong>{entry.name}</strong>
            {shortlist.includes(entry.id) && <Bookmark size={15} fill="currentColor" aria-label={t.providerShortlist} />}
            <ArrowRight size={17} aria-hidden />
          </button>)}
        </div>
      </div>}
      <Sheet open={Boolean(expanded && current)} onClose={() => setExpanded(false)} label={current?.name}>
        {current && <article className="provider-listing-sheet">
          <div className="provider-sheet-image">
            <img src={artwork[index]} width="480" height="220" alt="" />
            <small>{t.clinicIllustration}</small>
            <button type="button" className="icon-btn" onClick={() => setExpanded(false)} aria-label={t.back}><X size={20} /></button>
          </div>
          <h2>{current.name}</h2>
          {current.address && <p className="provider-sheet-address"><MapPin size={16} />{current.address}</p>}
          <div className="provider-sheet-actions">
            {details?.phone && <a className="btn sm" href={`tel:${details.phone.replace(/[^+\d]/g, '')}`}><Phone size={15} />{t.call}</a>}
            {current.maps_url && <a className="btn sm soft" href={current.maps_url} target="_blank" rel="noreferrer"><MapPin size={15} />{t.providerOpenMaps}</a>}
            <button className="icon-btn" type="button" aria-label={t.providerShortlist} aria-pressed={shortlist.includes(current.id)}
              disabled={shortlist.length === 2 && !shortlist.includes(current.id)}
              onClick={() => setShortlist(items => items.includes(current.id) ? items.filter(id => id !== current.id) : [...items, current.id])}>
              <Bookmark size={19} fill={shortlist.includes(current.id) ? 'currentColor' : 'none'} />
            </button>
          </div>
          <div className="provider-detail" aria-live="polite">
            {!details && <span>{detailsFailed ? t.providerUnavailable : t.statusThinking}</span>}
            {details?.website && <a href={details.website} target="_blank" rel="noreferrer">{t.providerWebsite} <ExternalLink size={14} /></a>}
            {!!details?.hours?.length && <details><summary>{t.providerHours}</summary><ul>{details.hours.map(day => <li key={day}>{day}</li>)}</ul></details>}
            {details?.wheelchair_entrance && <p>{t.providerAccessible}</p>}
            <small>{t.providerListingOnly}</small>
          </div>
        </article>}
      </Sheet>
    </section>
  )
}
