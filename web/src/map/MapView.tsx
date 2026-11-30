import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// MapLibre v6 resolves its worker relative to its own module URL, which Vite's dep bundling moves.
// Pointing it at the self-contained worker file works in dev and in the production build.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

maplibregl.setWorkerUrl(workerUrl)
import type { FeatureCollection, LineString, Point } from 'geojson'
import type { AppData, WardCode } from '../types'
import { geometryBounds, type Bounds } from '../data/geo'
import { loadBaseStyle } from './baseStyle'
import { easeInOut, lerpColor } from './color'

export interface CameraCommand {
  kind: 'fit' | 'ward' | 'hex'
  target?: string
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
  onHover: (h: { h3: string; x: number; y: number } | null) => void
  onSelect: (h3: string | null) => void
  onBasemap: (online: boolean) => void
  /** hands the map to add-on layers (dig-once) once its base layers exist */
  onMap?: (map: MLMap) => void
}

/** room for the finding banner (top) and legend (bottom-left) */
const FIT_PADDING = { top: 96, bottom: 40, left: 60, right: 60 }

const LINK_COLORS = { fast: '#43C98B', slow: '#E8C547', none: '#EF5350' }

export function MapView({ data, colors, selected, highlightWard, camera, links, dimmed, onHover, onSelect, onBasemap, onMap }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MLMap | null>(null)
  const [ready, setReady] = useState(false)
  const shownColors = useRef<Record<string, string>>({})
  const anim = useRef<number | null>(null)
  const hoverId = useRef<string | null>(null)
  const wardMarkers = useRef<maplibregl.Marker[]>([])
  const cb = useRef({ onHover, onSelect, onMap })
  cb.current = { onHover, onSelect, onMap }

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
          id: 'hex-line', type: 'line', source: 'hexes',
          paint: { 'line-color': '#080B12', 'line-width': 1, 'line-opacity': 0.9 },
        }, firstSymbol)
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
        cb.current.onMap?.(map)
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
    if (camera.kind === 'fit' && wardsBounds.current) {
      map.fitBounds(wardsBounds.current, { padding: FIT_PADDING, duration: 1200 })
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
