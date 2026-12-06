import { useEffect, useRef, useState } from 'react'
import type { ProviderListing } from '../lib/types'
import { useApp } from '../state'

type Coordinate = { lat: number; lng: number }
type MapView = {
  fitBounds: (bounds: Bounds, padding: number) => void
  panTo: (location: Coordinate) => void
  setZoom: (zoom: number) => void
}
type Bounds = { extend: (location: Coordinate) => void }
type Marker = { addListener: (event: string, onClick: () => void) => { remove: () => void }; map: MapView | null; zIndex: number }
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

export function ProviderMap({ entries, current, onSelect }: {
  entries: ProviderListing[]
  current?: ProviderListing
  onSelect: (id: string) => void
}) {
  const { t, config } = useApp()
  const [map, setMap] = useState<MapView>()
  const [unavailable, setUnavailable] = useState(false)
  const node = useRef<HTMLDivElement>(null)
  const key = config?.maps_browser_key
  const hasMarkers = entries.some(coordinates)

  useEffect(() => {
    if (!key || !hasMarkers) return
    let active = true
    setUnavailable(false)
    void loadMaps(key).then(maps => maps.importLibrary('maps')).then(({ Map }) => {
      if (!active || !node.current) return
      setMap(new Map(node.current, {
        center: { lat: 22.3, lng: 79.4 }, zoom: 4, maxZoom: 19,
        mapId: 'DEMO_MAP_ID', mapTypeControl: false, streetViewControl: false, fullscreenControl: false,
        gestureHandling: 'cooperative', zoomControl: true,
      }))
    }).catch(() => { if (active) setUnavailable(true) })
    return () => { active = false }
  }, [hasMarkers, key])

  useEffect(() => {
    if (!map || !key || !entries.length) return
    let active = true
    const cleanups: (() => void)[] = []
    void loadMaps(key).then(maps => Promise.all([maps.importLibrary('marker'), maps.importLibrary('core')])).then(([{ AdvancedMarkerElement }, { LatLngBounds }]) => {
      if (!active) return
      const bounds = new LatLngBounds()
      const markers = entries.flatMap((entry) => {
        const position = coordinates(entry)
        if (!position) return []
        const index = entries.indexOf(entry) + 1
        const pin = document.createElement('span')
        pin.className = 'provider-map-pin'
        pin.textContent = String(index)
        bounds.extend(position)
        const marker = new AdvancedMarkerElement({ position, map, title: entry.name, content: pin, gmpClickable: true })
        const listener = marker.addListener('click', () => onSelect(entry.id))
        cleanups.push(() => { listener.remove(); marker.map = null })
        return [position]
      })
      if (markers.length > 1) map.fitBounds(bounds, 52)
      else if (markers[0]) { map.panTo(markers[0]); map.setZoom(15) }
    }).catch(() => { if (active) setUnavailable(true) })
    return () => { active = false; cleanups.forEach(dispose => dispose()) }
  }, [entries, key, map, onSelect])

  useEffect(() => {
    const position = current && coordinates(current)
    if (position && map) map.panTo(position)
  }, [current, map])

  if (!hasMarkers) return null
  if (!key || unavailable) return <p className="provider-map-message">{t.providerMapFallback}</p>
  return <div className="provider-map" ref={node} aria-label={t.providerOpenMaps} />
}
