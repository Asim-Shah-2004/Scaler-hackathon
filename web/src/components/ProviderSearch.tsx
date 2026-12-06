import { ArrowRight, Bookmark, Crosshair, ExternalLink, MapPin, Phone, Search, Star, SlidersHorizontal, X } from 'lucide-react'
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

const priceLevels = ['PRICE_LEVEL_FREE', 'PRICE_LEVEL_INEXPENSIVE', 'PRICE_LEVEL_MODERATE', 'PRICE_LEVEL_EXPENSIVE', 'PRICE_LEVEL_VERY_EXPENSIVE']

function creditUrl(url?: string) {
  return url?.startsWith('https://') ? url : undefined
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
  const [filters, setFilters] = useState(false)
  const [minRating, setMinRating] = useState(0)
  const [maxPrice, setMaxPrice] = useState(-1)
  const [photo, setPhoto] = useState<{ name: string; url: string }>()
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
  const visible = useMemo(() => results.filter(entry => {
    const price = priceLevels.indexOf(entry.price_level ?? '')
    return (!minRating || (entry.rating ?? 0) >= minRating) && (maxPrice < 0 || (price >= 0 && price <= maxPrice))
  }), [results, minRating, maxPrice])
  const photoName = details?.photo?.name
  useEffect(() => {
    if (!expanded || !photoName) return
    const controller = new AbortController()
    void api.providerPhoto(photoName, controller.signal).then(({ url }) => {
      if (!controller.signal.aborted) setPhoto({ name: photoName, url })
    }).catch(() => undefined)
    return () => controller.abort()
  }, [expanded, photoName])
  const money = (price?: NonNullable<ProviderDetails['price_range']>['startPrice']) => {
    if (!price?.currencyCode || !/^[A-Z]{3}$/.test(price.currencyCode)) return ''
    const amount = Number(price.units ?? 0) + (price.nanos ?? 0) / 1e9
    return Number.isFinite(amount) ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: price.currencyCode, maximumFractionDigits: 0 }).format(amount) : ''
  }
  const range = [money(details?.price_range?.startPrice), money(details?.price_range?.endPrice)].filter(Boolean).join(' – ')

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
          <ProviderMap entries={visible} current={current} onSelect={selectPin} />
        </div>
        <div className="provider-directory-list">
          <div className="provider-filter-bar">
            <span translate="no">Google Maps</span>
            <button type="button" className="btn ghost sm" aria-expanded={filters} onClick={() => setFilters(!filters)}><SlidersHorizontal size={16} />{t.directoryFilters}</button>
          </div>
          {filters && <div className="provider-filters">
            <label className="workspace-field">{t.directoryRating}<select value={minRating} onChange={event => setMinRating(Number(event.target.value))}>
              <option value={0}>{t.directoryAny}</option><option value={3}>3+</option><option value={4}>4+</option><option value={4.5}>4.5+</option>
            </select></label>
            <label className="workspace-field">{t.directoryBudget}<select value={maxPrice} onChange={event => setMaxPrice(Number(event.target.value))}>
              <option value={-1}>{t.directoryAny}</option><option value={1}>{t.directoryLow}</option><option value={2}>{t.directoryModerate}</option>
            </select></label>
            <button className="link" type="button" onClick={() => { setMinRating(0); setMaxPrice(-1) }}>{t.directoryReset}</button>
          </div>}
          {!visible.length && <p role="status">{t.directoryNoMatches}</p>}
          {visible.map((entry, position) => <button type="button" className="provider-directory-row" key={entry.id}
            aria-haspopup="dialog" aria-expanded={expanded && entry.id === current?.id} onClick={() => selectPin(entry.id)}>
            <span className={`provider-monogram shade-${position % 4}`} aria-hidden>{entry.name.trim().charAt(0).toUpperCase()}</span>
            <span><strong>{entry.name}</strong>{entry.rating != null && <small><Star size={13} /> {entry.rating} {entry.rating_count != null && `(${entry.rating_count})`}</small>}</span>
            {shortlist.includes(entry.id) && <Bookmark size={15} fill="currentColor" aria-label={t.providerShortlist} />}
            <ArrowRight size={17} aria-hidden />
          </button>)}
        </div>
      </div>}
      <Sheet open={Boolean(expanded && current)} onClose={() => setExpanded(false)} label={current?.name}>
        {current && <article className="provider-listing-sheet">
          <div className="provider-sheet-title">
            <h2>{current.name}</h2><button type="button" className="icon-btn" onClick={() => setExpanded(false)} aria-label={t.back}><X size={20} /></button>
          </div>
          {expanded && photo && photo.name === photoName && <figure className="provider-sheet-image">
            <img src={photo.url} width="480" height="220" alt={current.name} />
            <figcaption>{details?.photo?.authorAttributions?.map((author, i) => creditUrl(author.uri)
              ? <a key={i} href={author.uri} target="_blank" rel="noreferrer">{author.displayName}</a>
              : <span key={i}>{author.displayName}</span>)}</figcaption>
          </figure>}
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
            {details && <p>{range ? `${t.directoryBudget} · ${range}` : t.directoryAskFee}</p>}
            {!!details?.reviews?.length && <section className="provider-reviews">
              <h3>{t.directoryReviews} <small translate="no">Google Maps</small></h3>
              {details.reviews.map(review => <article key={review.name}>
                <strong>{creditUrl(review.authorAttribution?.uri)
                  ? <a href={review.authorAttribution.uri} target="_blank" rel="noreferrer">{review.authorAttribution.displayName}</a>
                  : review.authorAttribution?.displayName}</strong>
                <small><Star size={13} /> {review.rating} {review.relativePublishTimeDescription}</small>
                {review.text?.text && <p>{review.text.text}</p>}
              </article>)}
            </section>}
            <small>{t.providerListingOnly}</small>
          </div>
        </article>}
      </Sheet>
    </section>
  )
}
