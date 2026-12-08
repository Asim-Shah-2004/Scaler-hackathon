// Transitions adapted from the user's GitHub fetching_location_screen.dart at 9d323b5a.
import { ArrowRight, MapPin } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { LatLngTuple } from 'leaflet'
import { api } from '../lib/api'
import type { ProviderListing } from '../lib/types'
import { Orb } from '../components/Orb'
import { NEIGHBOURHOOD_ZOOM, ProviderMap } from '../components/ProviderMap'
import { fmt } from '../lib/i18n'
import { useApp } from '../state'
import 'leaflet/dist/leaflet.css'
import '../styles/arrival.css'

const india: LatLngTuple = [20.5937, 78.9629]
const mumbai: LatLngTuple = [19.0760, 72.8777]
const names = [
  ['hi', 'सखी'], ['te', 'సఖి'], ['kn', 'ಸಖಿ'], ['bn', 'সখী'], ['gu', 'સખી'],
  ['pa', 'ਸਖੀ'], ['ta', 'சகி'], ['mr', 'सखी'], ['ml', 'സഖി'], ['or', 'ସଖୀ'], ['en', 'Sakhi'],
]
const holdWordMs = 310
const slideAt = names.length * holdWordMs + 100

function locate(): Promise<LatLngTuple | undefined> {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve(undefined)
    const deadline = window.setTimeout(() => resolve(undefined), 8200)
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      window.clearTimeout(deadline)
      resolve([coords.latitude, coords.longitude])
    }, () => {
      window.clearTimeout(deadline)
      resolve(undefined)
    }, { timeout: 8000, maximumAge: 300_000 })
  })
}

function neighbourhoodCenter(clinics: ProviderListing[], location?: LatLngTuple): LatLngTuple {
  const closest = clinics[0]?.location
  if (!closest) return location ?? mumbai
  if (location && Math.hypot(closest.latitude - location[0], closest.longitude - location[1]) < 0.007) {
    return location
  }
  return [closest.latitude, closest.longitude]
}

export function Arrival({ onDone }: { onDone: () => void }) {
  const { t, profile, setProfile } = useApp()
  const mapNode = useRef<HTMLDivElement>(null)
  const complete = useRef(onDone)
  complete.current = onDone
  const savedLocation = useRef({
    lat: profile?.lat, lon: profile?.lon, city: profile?.city,
  })
  const [word, setWord] = useState(0)
  const [scene, setScene] = useState<'intro' | 'slide' | 'map' | 'reveal' | 'landed' | 'starting'>('intro')
  const [location, setLocation] = useState<LatLngTuple>()
  const [clinics, setClinics] = useState<ProviderListing[]>([])
  const [selected, setSelected] = useState<string>()
  const selectClinic = useCallback((id: string) => setSelected(id), [])
  useEffect(() => {
    if (scene !== 'starting') return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(() => complete.current(), reduced ? 0 : 460)
    return () => window.clearTimeout(timer)
  }, [scene])

  useEffect(() => {
    if (!mapNode.current) return
    let active = true
    let releaseMap: (() => void) | undefined
    const abort = new AbortController()
    const motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timers: number[] = []
    const schedule = (callback: () => void, delay: number) => {
      timers.push(window.setTimeout(() => { if (active) callback() }, delay))
    }
    const pause = (ms: number) => new Promise<void>(resolve => schedule(resolve, ms))
    const location = locate()
    const mapLibrary = import('leaflet').catch(() => undefined)
    if (motion) names.slice(1).forEach((_, index) => schedule(() => setWord(index + 1), (index + 1) * holdWordMs))
    else setWord(names.length - 1)

    void (async () => {
      const mapHost = mapNode.current
      const library = await mapLibrary
      if (!active || !mapHost) return
      const map = library?.map(mapHost, {
        center: india, zoom: 4.2, zoomSnap: .1, zoomControl: false,
        dragging: false, scrollWheelZoom: false, touchZoom: false, doubleClickZoom: false,
        keyboard: false, boxZoom: false,
      })
      if (map && library) {
        map.setView(india, 4.2, { animate: false })
        library.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
          maxZoom: 20, attribution: 'Tiles &copy; Esri',
        }).addTo(map)
        releaseMap = () => map.remove()
      }
      const detected = location.then(point => {
        if (!active) return undefined
        const { lat, lon, city } = savedLocation.current
        const position: LatLngTuple | undefined = point ?? (lat != null && lon != null ? [lat, lon] : undefined)
        setLocation(position)
        if (point) void api.updateMe({ lat: point[0], lon: point[1] }).then(updated => { if (active) setProfile(updated) }).catch(() => undefined)
        const search = position ? { lat: position[0], lon: position[1] } : city ? { city } : null
        const clinics = search ? api.searchProviders(search, 'gynaecology', abort.signal, 'clinic', 16).catch(() => []) : Promise.resolve([])
        return { position, clinics }
      })
      await pause(motion ? slideAt : 900)
      setScene('slide')
      await pause(motion ? 360 : 0)
      setScene('map')
      const nearby = await detected
      if (!active || !nearby) return
      const target = nearby.position ?? mumbai
      await pause(motion ? 160 : 0)
      setScene('reveal')
      async function fly(point: LatLngTuple, zoom: number, duration: number) {
        if (!map) { await pause(motion ? duration : 80); return }
        if (!motion) { map.setView(point, zoom, { animate: false }); return }
        map.flyTo(point, zoom, { duration: duration / 1000 })
        await pause(duration)
      }
      await fly(india, 5.5, 430)
      await fly(target, 10.5, 760)
      const places = await Promise.race([nearby.clinics, pause(1100).then(() => [])])
      if (!active) return
      const pinned = places.filter(entry => entry.location).slice(0, 16)
      await fly(neighbourhoodCenter(pinned, nearby.position), NEIGHBOURHOOD_ZOOM, 880)
      if (!active) return
      if (map && library && nearby.position && pinned.length === 0) {
        library.marker(nearby.position, {
          icon: library.divIcon({ className: 'arrival-position', iconSize: [24, 24] }),
          title: t.locationSaved,
        }).addTo(map)
      }
      setClinics(pinned)
      setScene('landed')
      if (!pinned.length) {
        void nearby.clinics.then(results => {
          if (active) setClinics(results.filter(entry => entry.location).slice(0, 16))
        })
      }
    })().catch(() => {
      if (active) {
        setScene('landed')
      }
    })

    return () => {
      active = false
      abort.abort()
      timers.forEach(timer => window.clearTimeout(timer))
      releaseMap?.()
    }
  }, [setProfile, t.locationSaved])

  const showWord = scene === 'intro' || scene === 'slide'
  const landed = scene === 'landed' || scene === 'starting'
  const current = clinics.find(clinic => clinic.id === selected)
  const [lat, lng] = neighbourhoodCenter(clinics, location)
  return <main className="arrival" data-stage={scene}>
    <div className="arrival-map" ref={mapNode} aria-label={t.arrivalMap} />
    <div className={`arrival-veil ${scene === 'reveal' || landed ? 'clear' : ''}`} aria-hidden />
    {showWord && <div className={`arrival-words ${scene === 'slide' ? 'slide' : ''}`}>
      <span className="arrival-word" lang={names[word][0]} key={word}>{names[word][1]}</span>
    </div>}
    {landed && clinics.length > 0 && <div className="arrival-clinic-map">
      <ProviderMap arrivalLat={lat} arrivalLng={lng} entries={clinics} current={current} onSelect={selectClinic} />
    </div>}
    {landed && <>
      <header className="arrival-status">
        <MapPin size={16} aria-hidden />
        <h1>{clinics.length > 0 ? t.arrivalClinics : location ? t.locationSaved : t.arrivalMap}</h1>
        {clinics.length > 0 && <span>{fmt(t.providerFound, { n: clinics.length })}</span>}
      </header>
      <button className="arrival-start btn" type="button" disabled={scene === 'starting'} onClick={() => setScene('starting')}>
        {t.arrivalGetStarted}<ArrowRight size={19} />
      </button>
    </>}
    {scene === 'starting' && <div className="arrival-handoff" aria-hidden><Orb size={116} still /></div>}
  </main>
}
