import { ArrowLeft, ArrowRight, MapPin, Search } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, api } from '../lib/api'
import { specialty as specialtyName } from '../lib/labels'
import type { ProviderListing, ProviderSpecialty } from '../lib/types'
import { useApp } from '../state'

const specialties: ProviderSpecialty[] = ['gynaecology', 'obstetrics', 'endocrinology', 'fertility', 'mental_health', 'nutrition', 'general']

export function ProviderSearch({ request }: { request: { city?: string | null; specialty?: ProviderSpecialty } | null }) {
  const { t, profile, selectBodyRegion } = useApp()
  const [city, setCity] = useState(profile?.city ?? '')
  const [specialty, setSpecialty] = useState<ProviderSpecialty>('gynaecology')
  const [results, setResults] = useState<ProviderListing[]>([])
  const [shortlist, setShortlist] = useState<ProviderListing[]>([])
  const [index, setIndex] = useState(0)
  const [status, setStatus] = useState<'idle' | 'searching' | 'ready' | 'unavailable' | 'error'>('idle')
  const searchJob = useRef<AbortController | null>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  const search = useCallback(async (location: string | { lat: number; lon: number }, kind: ProviderSpecialty) => {
    if (typeof location === 'string' && location.trim().length < 2) return
    searchJob.current?.abort()
    const controller = new AbortController()
    searchJob.current = controller
    setStatus('searching')
    setResults([])
    setShortlist([])
    setIndex(0)
    try {
      const found = await api.searchProviders(typeof location === 'string' ? { city: location.trim() } : location, kind, controller.signal)
      if (controller.signal.aborted) return
      setResults(found)
      setStatus('ready')
    } catch (error) {
      if (controller.signal.aborted) return
      setStatus(error instanceof ApiError && error.status === 503 ? 'unavailable' : 'error')
    }
  }, [])

  useEffect(() => {
    if (request) {
      const kind = request.specialty ?? 'gynaecology'
      setSpecialty(kind)
      if (request.city) {
        setCity(request.city)
        void search(request.city, kind)
      }
    }
    return () => searchJob.current?.abort()
  }, [request, search])

  const current = results[index]
  const choose = (save: boolean) => {
    if (!current) return
    if (save && shortlist.length < 2) setShortlist((items) => [...items, current])
    selectBodyRegion()
    setIndex(index + 1)
  }

  return (
    <section className="workspace-card">
      <h2>{t.providerSearch}</h2>
      <form className="workspace-field nodrag" onSubmit={(event) => {
        event.preventDefault()
        void search(city, specialty)
      }}>
        <label className="workspace-field">
          {t.providerLocation}
          <input value={city} onChange={(event) => setCity(event.target.value)} maxLength={75} autoComplete="address-level2" />
        </label>
        <label className="workspace-field">
          {t.providerSpecialty}
          <select value={specialty} onChange={(event) => setSpecialty(event.target.value as ProviderSpecialty)}>
            {specialties.map((kind) => <option value={kind} key={kind}>{specialtyName(t, kind)}</option>)}
          </select>
        </label>
        <button className="btn block" type="submit" disabled={city.trim().length < 2}><Search size={17} />{t.providerSearch}</button>
        {navigator.geolocation && <button type="button" className="btn sm ghost" onClick={() => {
          navigator.geolocation.getCurrentPosition(
            ({ coords }) => void search({ lat: coords.latitude, lon: coords.longitude }, specialty),
            () => setStatus('error'), { timeout: 8000 },
          )
        }}><MapPin size={16} />{t.useLocation}</button>}
      </form>
      <div className="workspace-status" role="status">
        {status === 'searching' ? t.providerSearching : status === 'unavailable' ? t.providerUnavailable
          : status === 'error' ? t.networkProblem : status === 'ready' && !results.length ? t.providerNoResults : ''}
      </div>
      {current && shortlist.length < 2 && (
        <div className="workspace-provider nodrag nopan" onPointerDown={(event) => {
          touchStart.current = { x: event.clientX, y: event.clientY }
        }} onPointerCancel={() => { touchStart.current = null }} onPointerUp={(event) => {
          const start = touchStart.current
          touchStart.current = null
          if (!start) return
          const delta = event.clientX - start.x
          if (Math.abs(delta) > 50 && Math.abs(delta) > Math.abs(event.clientY - start.y)) choose(delta > 0)
        }}>
          <h3>{current.name}</h3>
          {current.address && <p><MapPin size={15} /> {current.address}</p>}
          <p>{t.providerListingOnly}</p>
          {current.maps_url && <a href={current.maps_url} target="_blank" rel="noreferrer">{t.providerOpenMaps}</a>}
        </div>
      )}
      {current && shortlist.length < 2 && (
        <div className="workspace-actions nodrag">
          <button className="btn sm ghost" type="button" onClick={() => choose(false)}><ArrowLeft size={15} /> {t.providerSkip}</button>
          <button className="btn sm" type="button" onClick={() => choose(true)}>{t.providerShortlist} <ArrowRight size={15} /></button>
        </div>
      )}
      {!!shortlist.length && (
        <div className="workspace-provider-compare">
          {shortlist.map((entry) => <div className="workspace-provider" key={entry.id}>
            <h3>{entry.name}</h3>
            <p>{entry.address}</p>
            {entry.maps_url && <a href={entry.maps_url} target="_blank" rel="noreferrer">{t.providerOpenMaps}</a>}
          </div>)}
        </div>
      )}
      {!!results.length && <small><span translate="no">Google Maps</span></small>}
    </section>
  )
}
