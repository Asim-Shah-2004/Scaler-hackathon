import { useEffect, useRef, useState } from 'react'
import type { LatLngTuple, Map as LeafletMap } from 'leaflet'
import type { ProviderListing } from '../lib/types'
import { useApp } from '../state'
import 'leaflet/dist/leaflet.css'

export const NEIGHBOURHOOD_ZOOM = 15

type Coordinate = { lat: number; lng: number }
type MapView = {
  fitBounds: (bounds: Bounds, padding: number) => void
  panTo: (location: Coordinate) => void
  setZoom: (zoom: number) => void
  setTilt: (tilt: number) => void
}
type Bounds = { extend: (location: Coordinate) => void }
type Marker = {
  addListener: (event: string, onClick: () => void) => { remove: () => void }
  map: MapView | null
  zIndex: number
  collisionBehavior: string
  anchorLeft: string
  anchorTop: string
}
type Maps = {
  importLibrary(name: 'maps'): Promise<{ Map: new (element: HTMLElement, options: object) => MapView }>
  importLibrary(name: 'core'): Promise<{ LatLngBounds: new () => Bounds }>
  importLibrary(name: 'marker'): Promise<{ AdvancedMarkerElement: new (options: object) => Marker }>
}
let loader: Promise<Maps> | undefined

function loadMaps(key: string) {
  return loader ??= new Promise<Maps>((resolve, reject) => {
    const target = window as Window & { google?: { maps: Maps }; careRelayMapsReady?: () => void }
    if (target.google?.maps) return resolve(target.google.maps)
    const script = document.createElement('script')
    const timer = window.setTimeout(fail, 10_000)
    function fail() {
      window.clearTimeout(timer)
      delete target.careRelayMapsReady
      script.remove()
      reject(new Error('Google Maps unavailable'))
    }
    target.careRelayMapsReady = () => {
      window.clearTimeout(timer)
      delete target.careRelayMapsReady
      if (target.google?.maps) resolve(target.google.maps)
      else fail()
    }
    script.async = true
    script.onerror = fail
    script.src = 'https://maps.googleapis.com/maps/api/js?' + new URLSearchParams({
      key, loading: 'async', callback: 'careRelayMapsReady', v: 'weekly',
    })
    document.head.append(script)
  }).catch((error) => {
    loader = undefined
    throw error
  })
}

function coordinates(entry: ProviderListing) {
  return entry.location && { lat: entry.location.latitude, lng: entry.location.longitude }
}

type ProviderMapProps = {
  entries: ProviderListing[]
  current?: ProviderListing
  onSelect: (id: string) => void
  arrivalLat?: number
  arrivalLng?: number
}

function ClinicMapFallback({ entries, current, onSelect, arrivalLat, arrivalLng }: ProviderMapProps) {
  const { t } = useApp()
  const node = useRef<HTMLDivElement>(null)
  const map = useRef<LeafletMap | null>(null)
  const pins = useRef(new Map<string, HTMLElement>())
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const selected = useRef(current?.id)
  selected.current = current?.id

  useEffect(() => {
    let cancelled = false
    let resize: ResizeObserver | undefined
    void import('leaflet').then(({ map: createMap, tileLayer, marker, divIcon }) => {
      if (cancelled || !node.current) return
      const surface = createMap(node.current, { scrollWheelZoom: false, maxZoom: 19 })
      map.current = surface
      tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles &copy; Esri',
        maxNativeZoom: 18,
      }).addTo(surface)
      const points: LatLngTuple[] = []
      entries.forEach((entry, index) => {
        const point = coordinates(entry)
        if (!point) return
        const location: LatLngTuple = [point.lat, point.lng]
        points.push(location)
        const pin = document.createElement('span')
        pin.className = 'provider-map-pin'
        pin.dataset.tone = String(index % 5)
        pin.classList.toggle('is-current', entry.id === selected.current)
        pin.textContent = String(index + 1)
        pins.current.set(entry.id, pin)
        const name = document.createElement('span')
        name.textContent = entry.name
        const place = marker(location, {
          title: entry.name,
          icon: divIcon({ className: 'provider-leaflet-pin', html: pin, iconSize: [28, 28] }),
        }).addTo(surface)
        const labelled = arrivalLat != null && arrivalLng != null && index < 6
        place.bindTooltip(name, {
          direction: labelled ? (index % 2 ? 'right' : 'left') : 'top',
          offset: labelled ? [index % 2 ? 13 : -13, 0] : [0, -5],
          permanent: labelled,
          className: labelled ? 'provider-leaflet-label' : '',
        })
        place.on('click', () => onSelectRef.current(entry.id))
        place.getElement()?.setAttribute('aria-label', entry.name)
      })
      const arrivalPosition: LatLngTuple | undefined = arrivalLat != null && arrivalLng != null ? [arrivalLat, arrivalLng] : undefined
      if (arrivalPosition) points.push(arrivalPosition)
      if (points.length === 1) surface.setView(points[0], NEIGHBOURHOOD_ZOOM)
      else surface.fitBounds(points, { padding: [38, 38], maxZoom: NEIGHBOURHOOD_ZOOM })
      resize = new ResizeObserver(() => surface.invalidateSize())
      resize.observe(node.current)
    }).catch(() => undefined)
    return () => {
      cancelled = true
      resize?.disconnect()
      map.current?.remove()
      map.current = null
      pins.current.clear()
    }
  }, [arrivalLat, arrivalLng, entries])

  useEffect(() => {
    const point = current && coordinates(current)
    if (point) map.current?.panTo([point.lat, point.lng])
    for (const [id, pin] of pins.current) pin.classList.toggle('is-current', id === current?.id)
  }, [current])

  return <div className="provider-map provider-map-fallback" ref={node} aria-label={t.providerOpenMaps} />
}

export function ProviderMap({ entries, current, onSelect, arrivalLat, arrivalLng }: ProviderMapProps) {
  const { t, config, language } = useApp()
  const arrival = arrivalLat != null && arrivalLng != null
  const [map, setMap] = useState<MapView>()
  const [unavailable, setUnavailable] = useState(false)
  const node = useRef<HTMLDivElement>(null)
  const key = config?.maps_browser_key
  const animated = useRef(false)
  const pins = useRef(new Map<string, HTMLElement>())
  const clinicLabels = useRef(new Map<string, { marker: Marker; node: HTMLElement; anchorLeft: string; priority: number }>())
  const selected = useRef(current?.id)
  selected.current = current?.id
  const hasMarkers = entries.some(coordinates)

  useEffect(() => {
    if (!key || !hasMarkers) return
    let active = true
    let observer: MutationObserver | undefined
    animated.current = false
    setUnavailable(false)
    void loadMaps(key).then(maps => maps.importLibrary('maps')).then(({ Map }) => {
      if (!active || !node.current) return
      const target = node.current
      observer = new MutationObserver(() => {
        if (target.querySelector('.gm-err-container')) {
          observer?.disconnect()
          if (active) setUnavailable(true)
        }
      })
      observer.observe(target, { childList: true, subtree: true })
      setMap(new Map(target, {
        center: arrival ? { lat: arrivalLat, lng: arrivalLng } : { lat: 22.3, lng: 79.4 },
        zoom: arrival ? NEIGHBOURHOOD_ZOOM : 4, maxZoom: 19,
        mapId: 'DEMO_MAP_ID', ...(arrival ? { mapTypeId: 'satellite' } : {}), mapTypeControl: false, streetViewControl: false, fullscreenControl: false,
        gestureHandling: arrival ? 'greedy' : 'cooperative', zoomControl: true, rotateControl: !arrival,
      }))
    }).catch(() => { if (active) setUnavailable(true) })
    return () => { active = false; observer?.disconnect() }
  }, [hasMarkers, key, arrival, arrivalLat, arrivalLng])

  useEffect(() => {
    if (!map || !key || !entries.length) return
    let active = true
    const cleanups: (() => void)[] = []
    const timers: number[] = []
    void loadMaps(key).then(maps => Promise.all([maps.importLibrary('marker'), maps.importLibrary('core')])).then(([{ AdvancedMarkerElement }, { LatLngBounds }]) => {
      if (!active) return
      const bounds = new LatLngBounds()
      const countFormat = new Intl.NumberFormat(language)
      const markers = entries.flatMap((entry, index) => {
        const position = coordinates(entry)
        if (!position) return []
        const pin = document.createElement('span')
        pin.className = 'provider-map-pin'
        if (arrival) pin.dataset.tone = String(index % 5)
        pin.classList.toggle('is-current', entry.id === selected.current)
        pin.textContent = String(index + 1)
        pins.current.set(entry.id, pin)
        bounds.extend(position)
        const marker = new AdvancedMarkerElement({
          position, map, title: entry.name, content: pin, gmpClickable: true,
          ...(arrival ? { zIndex: entries.length + 1 } : {}),
        })
        const listener = marker.addListener('click', () => onSelect(entry.id))
        cleanups.push(() => { listener.remove(); marker.map = null; pins.current.delete(entry.id) })
        if (arrival) {
          const card = document.createElement('span')
          card.className = 'arrival-clinic-card'
          card.dataset.tone = String(index % 5)
          const info = document.createElement('span')
          info.className = 'arrival-clinic-info'
          const name = document.createElement('strong')
          name.textContent = entry.name
          info.append(name)
          if (entry.rating != null) {
            const rating = document.createElement('small')
            rating.className = 'arrival-clinic-rating'
            rating.textContent = entry.rating_count
              ? `★ ${entry.rating.toFixed(1)} · ${countFormat.format(entry.rating_count)}`
              : `★ ${entry.rating.toFixed(1)}`
            info.append(rating)
          }
          if (entry.address) {
            const address = document.createElement('span')
            address.className = 'arrival-clinic-address'
            address.textContent = entry.address
            info.append(address)
          }
          card.append(info)
          const anchorLeft = index % 2 ? '18px' : 'calc(-100% - 18px)'
          const priority = entries.length - index
          const label = new AdvancedMarkerElement({
            map, position, title: entry.name, content: card, gmpClickable: true,
            anchorLeft, anchorTop: '-65%', collisionBehavior: 'OPTIONAL_AND_HIDES_LOWER_PRIORITY',
            zIndex: priority,
          })
          const labelListener = label.addListener('click', () => onSelect(entry.id))
          clinicLabels.current.set(entry.id, { marker: label, node: card, anchorLeft, priority })
          cleanups.push(() => {
            labelListener.remove()
            label.map = null
            clinicLabels.current.delete(entry.id)
          })
        }
        return [position]
      })
      const settle = () => {
        if (markers.length > 1) map.fitBounds(bounds, 52)
        else if (markers[0]) { map.panTo(markers[0]); map.setZoom(15) }
        if (!arrival && markers.length && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) timers.push(window.setTimeout(() => map.setTilt(35), 350))
      }
      if (arrival) return
      if (!animated.current && markers[0] && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        map.panTo(markers[0])
        timers.push(window.setTimeout(() => map.setZoom(7), 180))
        timers.push(window.setTimeout(() => map.setZoom(11), 440))
        timers.push(window.setTimeout(settle, 730))
      } else settle()
      animated.current = true
    }).catch(() => { if (active) setUnavailable(true) })
    return () => { active = false; timers.forEach(timer => window.clearTimeout(timer)); cleanups.forEach(dispose => dispose()) }
  }, [entries, key, map, onSelect, arrival, language])

  useEffect(() => {
    const position = current && coordinates(current)
    if (position && map) map.panTo(position)
    for (const [id, pin] of pins.current) pin.classList.toggle('is-current', id === current?.id)
    for (const [id, label] of clinicLabels.current) {
      const selected = id === current?.id
      label.node.classList.toggle('is-current', selected)
      label.marker.collisionBehavior = selected ? 'REQUIRED' : 'OPTIONAL_AND_HIDES_LOWER_PRIORITY'
      label.marker.anchorLeft = selected ? '-50%' : label.anchorLeft
      label.marker.anchorTop = selected ? '10px' : '-65%'
      label.marker.zIndex = selected ? entries.length + 2 : label.priority
    }
  }, [current, map, entries.length])

  if (!hasMarkers) return null
  if (!key || unavailable) return <ClinicMapFallback {...{ entries, current, onSelect, arrivalLat, arrivalLng }} />
  return <div className="provider-map" ref={node} aria-label={t.providerOpenMaps} />
}
