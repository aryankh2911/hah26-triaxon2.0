import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// MapLibre v6 resolves its worker relative to its own module URL, which Vite's dep bundling moves.
// Pointing it at the self-contained worker file works in dev and in the production build.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

maplibregl.setWorkerUrl(workerUrl)
import type { FeatureCollection, LineString, Point } from 'geojson'
import type { AppData, TimeKey, WardCode } from '../types'
import { TIME_LABEL } from '../types'
import { geometryBounds, type Bounds } from '../data/geo'
import { loadBaseStyle } from './baseStyle'
import { easeInOut, lerpColor } from './color'

export interface CameraCommand {
  kind: 'fit' | 'ward' | 'hex' | 'tilt'
  target?: string
  /** for 'tilt' (and optionally 'fit'): camera pitch and bearing in degrees */
  pitch?: number
  bearing?: number
  duration?: number
  nonce: number
}

export interface SiteLink {
  name: string
  lon: number
  lat: number
  status: 'fast' | 'slow' | 'none'
}

interface Props {
  data: AppData
  colors: Record<string, string>
  selected: string | null
  highlightWard: WardCode | null
  camera: CameraCommand
  links: { from: [number, number]; sites: SiteLink[] } | null
  dimmed: boolean
  network: { rail: boolean; bus: boolean }
  time: TimeKey
  /** h3 → 0..1 extrusion height (real data), or null for the flat map */
  extrude: Record<string, number> | null
  onReady?: (map: MLMap) => void
  onHover: (h: { h3: string; x: number; y: number } | null) => void
  onSelect: (h3: string | null) => void
  onBasemap: (online: boolean) => void
  /** hands the map to add-on layers (dig-once) once its base layers exist */
}

/** room for the finding banner (top) and legend (bottom-left) */
const FIT_PADDING = { top: 96, bottom: 40, left: 60, right: 60 }

const LINK_COLORS = { fast: '#43C98B', slow: '#E8C547', none: '#EF5350' }

export function MapView({ data, colors, selected, highlightWard, camera, links, dimmed, network, time, extrude, onReady, onHover, onSelect, onBasemap }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MLMap | null>(null)
  const [ready, setReady] = useState(false)
  const shownColors = useRef<Record<string, string>>({})
  const anim = useRef<number | null>(null)
  const hoverId = useRef<string | null>(null)
  const wardMarkers = useRef<maplibregl.Marker[]>([])
  const cb = useRef({ onHover, onSelect })
  cb.current = { onHover, onSelect }
  const timeRef = useRef(time)
  timeRef.current = time
  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady

  const wardsBounds = useRef<Bounds | null>(null)

  // ---- init -------------------------------------------------------------
  useEffect(() => {
    let cancelled = false
    let map: MLMap | null = null
    let resizeObs: ResizeObserver | null = null
    ;(async () => {
      const { style, online } = await loadBaseStyle()
      if (cancelled || !container.current) return
      onBasemap(online)
      const geoms = [
        ...(data.wards?.features ?? []).map((f) => f.geometry),
        ...(data.areas?.features ?? []).map((f) => f.geometry),
      ]
      wardsBounds.current = geometryBounds(geoms)
      map = new maplibregl.Map({
        container: container.current,
        style,
        bounds: wardsBounds.current ?? [[72.82, 19.03], [72.93, 19.14]],
        fitBoundsOptions: { padding: FIT_PADDING },
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        maxZoom: 16,
        minZoom: 10,
      })
      map!.touchZoomRotate.disableRotation()
      map!.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
      mapRef.current = map
      if (import.meta.env.DEV) (window as unknown as { __ibMap?: MLMap }).__ibMap = map!
      // Keep the three wards framed when the window or pane is resized (unless the user has zoomed in)
      let lastW = container.current.clientWidth
      resizeObs = new ResizeObserver(() => {
        const w = container.current?.clientWidth ?? 0
        if (!map || !wardsBounds.current || Math.abs(w - lastW) < 40) return
        lastW = w
        if (map.getZoom() < 13) map.fitBounds(wardsBounds.current, { padding: FIT_PADDING, duration: 0 })
      })
      resizeObs.observe(container.current)
      map!.on('load', () => {
        if (!map) return
        const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id

        map.addSource('wards', { type: 'geojson', data: data.wards ?? { type: 'FeatureCollection', features: [] } })
        map.addSource('hexes', {
          type: 'geojson',
          promoteId: 'h3_id',
          data: data.areas ?? { type: 'FeatureCollection', features: [] },
        })
        map.addSource('links', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
        map.addSource('sites', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })

        map.addLayer({
          id: 'ward-fill', type: 'fill', source: 'wards',
          paint: { 'fill-color': '#36C5F0', 'fill-opacity': 0.025 },
        }, firstSymbol)
        map.addLayer({
          id: 'hex-fill', type: 'fill', source: 'hexes',
          paint: {
            'fill-color': ['coalesce', ['feature-state', 'color'], '#3A4556'],
            'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.92, 0.74],
            'fill-opacity-transition': { duration: 400 },
          },
        }, firstSymbol)
        map.addLayer({
          id: 'hex-3d', type: 'fill-extrusion', source: 'hexes',
          layout: { visibility: 'none' },
          paint: {
            'fill-extrusion-color': ['coalesce', ['feature-state', 'color'], '#3A4556'],
            // up to ~1.8 km tall at the top of the scale: exaggerated on purpose, labelled as such in the UI
            'fill-extrusion-height': ['*', ['coalesce', ['feature-state', 'h'], 0], 1800],
            'fill-extrusion-base': 0,
            'fill-extrusion-opacity': 0.92,
            'fill-extrusion-height-transition': { duration: 900 },
          },
        }, firstSymbol)
        map.addLayer({
          id: 'hex-line', type: 'line', source: 'hexes',
          paint: { 'line-color': '#080B12', 'line-width': 1, 'line-opacity': 0.9 },
        }, firstSymbol)
        // ---- transit network (optional file) ----
        map.addSource('network', { type: 'geojson', data: data.network ?? { type: 'FeatureCollection', features: [] } })
        const dep0: maplibregl.ExpressionSpecification = ['coalesce', ['get', `dep_${timeRef.current}`], 0]
        map.addLayer({
          id: 'net-bus', type: 'line', source: 'network', filter: ['==', ['get', 'kind'], 'bus'],
          layout: { 'line-cap': 'round', visibility: 'none' },
          paint: busPaint(dep0),
        })
        for (const kind of ['rail', 'metro'] as const) {
          const w = kind === 'rail' ? 3.2 : 2.4
          map.addLayer({
            id: `net-${kind}-casing`, type: 'line', source: 'network', filter: ['==', ['get', 'kind'], kind],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#080B12', 'line-width': w + 2.6, 'line-opacity': 0.85 },
          })
          map.addLayer({
            id: `net-${kind}`, type: 'line', source: 'network', filter: ['==', ['get', 'kind'], kind],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': ['coalesce', ['get', 'color'], '#C9D6E8'], 'line-width': w },
          })
        }
        map.addLayer({
          id: 'net-stations', type: 'circle', source: 'network', filter: ['==', ['get', 'kind'], 'station'],
          paint: stationPaint(dep0),
        })
        const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'net-popup', offset: 10 })
        map.on('mousemove', 'net-stations', (e) => {
          const p = e.features?.[0]?.properties as Record<string, unknown> | undefined
          if (!p) return
          const t = timeRef.current
          const n = Number(p[`dep_${t}`] ?? 0)
          const mode = p.mode === 'metro' ? 'Metro' : 'Rail'
          popup.setLngLat(e.lngLat).setHTML(
            `<div class="np-name">${String(p.name ?? '')}</div><div class="np-sub">${mode} station · ${TIME_LABEL[t]}</div>` +
            (n > 0 ? `<div class="np-val">${n % 1 ? n.toFixed(1) : n} ${n === 1 ? 'departure' : 'departures'} / hour</div>` : '<div class="np-none">No service this hour</div>'),
          ).addTo(map!)
        })
        map.on('mouseleave', 'net-stations', () => popup.remove())

        map.addLayer({
          id: 'ward-glow', type: 'line', source: 'wards',
          filter: ['==', ['get', 'ward'], '__none__'],
          paint: { 'line-color': '#EF5350', 'line-width': 10, 'line-blur': 8, 'line-opacity': 0.75 },
        })
        map.addLayer({
          id: 'ward-line', type: 'line', source: 'wards',
          paint: { 'line-color': '#C9D6E8', 'line-width': 1.4, 'line-opacity': 0.75, 'line-dasharray': [3, 2] },
        })
        map.addLayer({
          id: 'links', type: 'line', source: 'links',
          layout: { 'line-cap': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': 1.4,
            'line-opacity': 0.75,
            'line-dasharray': [2, 2],
          },
        })
        map.addLayer({
          id: 'sites', type: 'circle', source: 'sites',
          paint: {
            'circle-radius': 5,
            'circle-color': ['get', 'color'],
            'circle-stroke-color': '#080B12',
            'circle-stroke-width': 2,
          },
        })
        map.addLayer({
          id: 'hex-selected-glow', type: 'line', source: 'hexes',
          filter: ['==', ['get', 'h3_id'], '__none__'],
          paint: { 'line-color': '#FFFFFF', 'line-width': 8, 'line-blur': 6, 'line-opacity': 0.35 },
        })
        map.addLayer({
          id: 'hex-selected', type: 'line', source: 'hexes',
          filter: ['==', ['get', 'h3_id'], '__none__'],
          paint: { 'line-color': '#FFFFFF', 'line-width': 2.5 },
        })

        map.on('mousemove', 'hex-fill', (e) => {
          const f = e.features?.[0]
          const id = f?.properties?.h3_id as string | undefined
          if (!id) return
          if (hoverId.current && hoverId.current !== id) map!.setFeatureState({ source: 'hexes', id: hoverId.current }, { hover: false })
          hoverId.current = id
          map!.setFeatureState({ source: 'hexes', id }, { hover: true })
          map!.getCanvas().style.cursor = 'pointer'
          cb.current.onHover({ h3: id, x: e.point.x, y: e.point.y })
        })
        map.on('mouseleave', 'hex-fill', () => {
          if (hoverId.current) map!.setFeatureState({ source: 'hexes', id: hoverId.current }, { hover: false })
          hoverId.current = null
          map!.getCanvas().style.cursor = ''
          cb.current.onHover(null)
        })
        map.on('click', (e) => {
          const f = map!.queryRenderedFeatures(e.point, { layers: ['hex-fill'] })[0]
          cb.current.onSelect((f?.properties?.h3_id as string) ?? null)
        })

        // Ward labels as HTML markers (works with or without basemap glyphs)
        const byWard: Record<string, { sx: number; sy: number; n: number; label: string }> = {}
        Object.values(data.hexIndex).forEach((h) => {
          const w = (byWard[h.ward] ??= { sx: 0, sy: 0, n: 0, label: h.wardLabel })
          w.sx += h.centroid[0]; w.sy += h.centroid[1]; w.n++
        })
        wardMarkers.current = Object.entries(byWard).map(([code, w]) => {
          const el = document.createElement('div')
          el.className = 'ward-label'
          const [name, sub] = splitWardLabel(w.label, code)
          el.innerHTML = `<span class="ward-code">${code}</span><span class="ward-name">${name}</span>${sub ? `<span class="ward-sub">${sub}</span>` : ''}`
          return new maplibregl.Marker({ element: el }).setLngLat([w.sx / w.n, w.sy / w.n]).addTo(map!)
        })

        setReady(true)
        onReadyRef.current?.(map)
      })
    })()
    return () => {
      cancelled = true
      resizeObs?.disconnect()
      if (anim.current) cancelAnimationFrame(anim.current)
      wardMarkers.current.forEach((m) => m.remove())
      map?.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- colour tween -------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const from = { ...shownColors.current }
    const ids = Object.keys(colors)
    const start = performance.now()
    const DURATION = 550
    if (anim.current) cancelAnimationFrame(anim.current)
    const step = (now: number) => {
      const t = easeInOut(Math.min(1, (now - start) / DURATION))
      for (const id of ids) {
        const c = from[id] ? lerpColor(from[id], colors[id], t) : colors[id]
        map.setFeatureState({ source: 'hexes', id }, { color: c })
        shownColors.current[id] = c
      }
      if (t < 1) anim.current = requestAnimationFrame(step)
    }
    anim.current = requestAnimationFrame(step)
  }, [colors, ready])

  // ---- selection + pulse -------------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const filter: maplibregl.FilterSpecification = ['==', ['get', 'h3_id'], selected ?? '__none__']
    map.setFilter('hex-selected', filter)
    map.setFilter('hex-selected-glow', filter)
    if (!selected) return
    let raf = 0
    const t0 = performance.now()
    const pulse = (now: number) => {
      const k = (Math.sin((now - t0) / 380) + 1) / 2
      map.setPaintProperty('hex-selected-glow', 'line-width', 6 + k * 8)
      map.setPaintProperty('hex-selected-glow', 'line-opacity', 0.2 + k * 0.35)
      raf = requestAnimationFrame(pulse)
    }
    raf = requestAnimationFrame(pulse)
    return () => cancelAnimationFrame(raf)
  }, [selected, ready])

  // ---- ward highlight ------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    map.setFilter('ward-glow', ['==', ['get', 'ward'], highlightWard ?? '__none__'])
  }, [highlightWard, ready])

  // ---- 3D extrusion of the real hexagons --------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !map.getLayer('hex-3d')) return
    if (!extrude) {
      for (const id of Object.keys(data.hexIndex)) map.setFeatureState({ source: 'hexes', id }, { h: 0 })
      const t = setTimeout(() => map.getLayer('hex-3d') && map.setLayoutProperty('hex-3d', 'visibility', 'none'), 900)
      map.setLayoutProperty('hex-line', 'visibility', 'visible')
      return () => clearTimeout(t)
    }
    map.setLayoutProperty('hex-3d', 'visibility', 'visible')
    map.setLayoutProperty('hex-line', 'visibility', 'none')
    // start from 0 so heights grow in
    const raf = requestAnimationFrame(() => {
      for (const id of Object.keys(data.hexIndex)) map.setFeatureState({ source: 'hexes', id }, { h: Math.max(0.015, extrude[id] ?? 0) })
    })
    return () => cancelAnimationFrame(raf)
  }, [extrude, ready, data.hexIndex])

  // ---- transit network: visibility + time ---------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !map.getLayer('net-bus')) return
    const vis = (on: boolean) => (on && data.network ? 'visible' : 'none')
    map.setLayoutProperty('net-bus', 'visibility', vis(network.bus))
    for (const id of ['net-rail-casing', 'net-rail', 'net-metro-casing', 'net-metro', 'net-stations']) {
      map.setLayoutProperty(id, 'visibility', vis(network.rail))
    }
    const dep: maplibregl.ExpressionSpecification = ['coalesce', ['get', `dep_${time}`], 0]
    type PaintKey = Parameters<MLMap['setPaintProperty']>[1]
    for (const [k, v] of Object.entries(busPaint(dep))) map.setPaintProperty('net-bus', k as PaintKey, v)
    for (const [k, v] of Object.entries(stationPaint(dep))) map.setPaintProperty('net-stations', k as PaintKey, v)
  }, [network.rail, network.bus, time, ready, data.network])

  // ---- dim hexes (demo emphasis) ------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    map.setPaintProperty('hex-fill', 'fill-opacity', dimmed
      ? ['case', ['==', ['get', 'ward'], highlightWard ?? '__none__'], 0.85, 0.28]
      : ['case', ['boolean', ['feature-state', 'hover'], false], 0.92, 0.74])
  }, [dimmed, highlightWard, ready])

  // ---- job-site links ------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const lines: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] }
    const pts: FeatureCollection<Point> = { type: 'FeatureCollection', features: [] }
    links?.sites.forEach((s) => {
      const color = LINK_COLORS[s.status]
      lines.features.push({ type: 'Feature', properties: { color }, geometry: { type: 'LineString', coordinates: [links.from, [s.lon, s.lat]] } })
      pts.features.push({ type: 'Feature', properties: { color, name: s.name }, geometry: { type: 'Point', coordinates: [s.lon, s.lat] } })
    })
    ;(map.getSource('links') as GeoJSONSource).setData(lines)
    ;(map.getSource('sites') as GeoJSONSource).setData(pts)
  }, [links, ready])

  // ---- camera --------------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    if (camera.kind === 'tilt') {
      map.easeTo({ pitch: camera.pitch ?? 0, bearing: camera.bearing ?? 0, duration: camera.duration ?? 2400, essential: true })
    } else if (camera.kind === 'fit' && wardsBounds.current) {
      map.fitBounds(wardsBounds.current, { padding: FIT_PADDING, duration: camera.duration ?? 1200, pitch: camera.pitch ?? 0, bearing: camera.bearing ?? 0 })
    } else if (camera.kind === 'ward' && camera.target) {
      const geoms = (data.wards?.features ?? []).filter((f) => f.properties.ward === camera.target).map((f) => f.geometry)
      const b = geometryBounds(geoms)
      if (b) map.fitBounds(b, { padding: { top: 120, bottom: 80, left: 80, right: 80 }, duration: 1800 })
    } else if (camera.kind === 'hex' && camera.target) {
      const c = data.hexIndex[camera.target]?.centroid
      if (c) map.flyTo({ center: c, zoom: 13.4, duration: 1800, essential: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera.nonce, ready])

  // maplibre's CSS sets `.maplibregl-map { position: relative }`, so the container fills a positioned wrapper
  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" />
    </div>
  )
}

function splitWardLabel(label: string, code: string): [string, string] {
  const m = label.match(/^(.*?)\s*\((.*)\)$/)
  if (m) return [m[2], m[1]]
  return [label, code]
}

/** Bus segments: thicker = more buses per hour around the selected time; faint when there are none. */
function busPaint(dep: maplibregl.ExpressionSpecification) {
  return {
    'line-color': ['case', ['>', dep, 0], '#D5DEEA', '#4A5568'] as maplibregl.ExpressionSpecification,
    'line-width': ['interpolate', ['linear'], dep, 0, 0.7, 4, 1.2, 15, 2.2, 40, 3.6] as maplibregl.ExpressionSpecification,
    'line-opacity': ['case', ['>', dep, 0], 0.7, 0.22] as maplibregl.ExpressionSpecification,
  }
}

/** Stations: filled when trains run around the selected time, hollow when they don't. */
function stationPaint(dep: maplibregl.ExpressionSpecification) {
  return {
    'circle-radius': ['case', ['==', ['get', 'mode'], 'rail'], 4.2, 3.4] as maplibregl.ExpressionSpecification,
    'circle-color': ['case', ['>', dep, 0], '#FFFFFF', '#080B12'] as maplibregl.ExpressionSpecification,
    'circle-stroke-color': ['case', ['>', dep, 0], '#080B12', '#8592A6'] as maplibregl.ExpressionSpecification,
    'circle-stroke-width': 1.6,
  }
}
