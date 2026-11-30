// Dig-once layers on the shared MapLibre map: 3D hex columns, trenches by state, the selected clash,
// the trunk water main, flood spots and (in the permit check) clickable roads.
import { useEffect, useMemo, useRef } from 'react'
import type { GeoJSONSource, Map as MLMap, MapMouseEvent } from 'maplibre-gl'
import type { Feature, FeatureCollection, MultiLineString, Point } from 'geojson'
import type { DigWorld, LngLat, Permit, Road } from './data'
import { openOn } from './data'

export const TRENCH = {
  clash: '#F18A59', redig: '#DC3C3D', solo: '#93A8B6', merged: '#F2F2EC', flood: '#3FA7DC',
  future: '#5A6B7C', done: '#3C4757', check: '#F5C400',
}

export interface DigHover { kind: 'permit' | 'road' | 'tender' | 'hex'; id: string; x: number; y: number }
export const TENDER = '#E9DFC4'

interface Props {
  map: MLMap | null
  w: DigWorld
  on: boolean
  checking: boolean
  date: string
  merged: Set<string>
  selCluster: string | null
  selPermit: string | null
  checkRoads: Road[]
  /** hex id → column height in metres */
  heights: Record<string, number>
  /** paths to fly to (On record panel) */
  focus?: LngLat[][] | null
  onPickPermit: (p: Permit) => void
  onPickRoad: (r: Road) => void
  onHover: (h: DigHover | null) => void
}

const LAYERS = ['dig-hex-3d', 'dig-tender-case', 'dig-tender', 'dig-pipe', 'dig-sel', 'dig-trench-case', 'dig-trench', 'dig-flood-pulse', 'dig-flood', 'dig-roads', 'dig-check']

export function DigMapLayers(p: Props) {
  const { map, w } = p
  const cb = useRef(p)
  cb.current = p
  const added = useRef(false)
  const clusterMembers = useMemo(() => {
    const m = new Map<string, string>()
    w.clusters.forEach((c) => c.members.forEach((id) => m.set(id, c.id)))
    return m
  }, [w])

  // ---- add sources + layers once -------------------------------------------------------------
  useEffect(() => {
    if (!map || added.current) return
    const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id
    const empty: FeatureCollection = { type: 'FeatureCollection', features: [] }
    map.addSource('dig-trenches', { type: 'geojson', data: empty, promoteId: 'id' })
    map.addSource('dig-sel', { type: 'geojson', data: empty })
    map.addSource('dig-check', { type: 'geojson', data: empty })
    map.addSource('dig-roads', {
      type: 'geojson', promoteId: 'sid',
      data: { type: 'FeatureCollection', features: w.roads.map((r): Feature<MultiLineString> => ({ type: 'Feature', properties: { sid: r.sid, name: r.name, concreted: r.concreted_on ? 1 : 0 }, geometry: { type: 'MultiLineString', coordinates: r.paths } })) },
    })
    map.addSource('dig-pipes', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: w.ctx.filter((c) => c.kind === 'pipeline' && c.paths).map((c): Feature<MultiLineString> => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: c.paths! } })) },
    })
    // flood spots: the ward records cover all nine wards; fall back to the analysis summary
    const spots = w.records ? Object.values(w.records).flatMap((r) => r.flood_spots) : w.summary.flood_spots
    map.addSource('dig-flood', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: spots.map((f): Feature<Point> => ({ type: 'Feature', properties: { name: f.name }, geometry: { type: 'Point', coordinates: f.lnglat } })) },
    })
    map.addSource('dig-tenders', {
      type: 'geojson', promoteId: 'i',
      data: { type: 'FeatureCollection', features: w.tenders.map((t, i): Feature<MultiLineString> => ({ type: 'Feature', properties: { i: String(i) }, geometry: { type: 'MultiLineString', coordinates: t.paths } })) },
    })
    const hidden = { visibility: 'none' as const }
    map.addLayer({
      id: 'dig-hex-3d', type: 'fill-extrusion', source: 'hexes', layout: hidden,
      paint: {
        'fill-extrusion-color': ['coalesce', ['feature-state', 'color'], '#3A4556'],
        'fill-extrusion-height': ['coalesce', ['feature-state', 'h'], 0],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.55,
        'fill-extrusion-height-transition': { duration: 900 },
      },
    }, firstSymbol)
    map.addLayer({
      id: 'dig-roads', type: 'line', source: 'dig-roads', layout: { ...hidden, 'line-cap': 'round' },
      paint: {
        'line-color': ['case', ['boolean', ['feature-state', 'hover'], false], TRENCH.check, ['==', ['get', 'concreted'], 1], '#C9D6E8', '#4A5A6E'],
        'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.2, 15, 5],
        'line-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 1, 0.75],
      },
    })
    // real: streets named in BMC road-works tenders (drawn under the simulated trenches)
    map.addLayer({
      id: 'dig-tender-case', type: 'line', source: 'dig-tenders', layout: { ...hidden, 'line-cap': 'round' },
      paint: { 'line-color': TENDER, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 5, 15, 16], 'line-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.35, 0.12], 'line-blur': 2 },
    })
    map.addLayer({
      id: 'dig-tender', type: 'line', source: 'dig-tenders', layout: { ...hidden, 'line-cap': 'butt' },
      paint: { 'line-color': TENDER, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.4, 15, 4], 'line-dasharray': [1.6, 1.1], 'line-opacity': 0.9 },
    })
    map.addLayer({
      id: 'dig-pipe', type: 'line', source: 'dig-pipes', layout: hidden,
      paint: { 'line-color': '#338CED', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2, 15, 6], 'line-dasharray': [2, 1.2], 'line-opacity': 0.85 },
    })
    map.addLayer({
      id: 'dig-sel', type: 'line', source: 'dig-sel', layout: { ...hidden, 'line-cap': 'round' },
      paint: { 'line-color': TRENCH.check, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 10, 15, 26], 'line-opacity': 0.28, 'line-blur': 4 },
    })
    map.addLayer({
      id: 'dig-trench-case', type: 'line', source: 'dig-trenches', layout: { ...hidden, 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#05070B', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, ['*', ['get', 'w'], 1.6], 15, ['*', ['get', 'w'], 4.6]], 'line-opacity': ['get', 'o'] },
    })
    map.addLayer({
      id: 'dig-trench', type: 'line', source: 'dig-trenches', layout: { ...hidden, 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'c'],
        'line-width': ['interpolate', ['linear'], ['zoom'], 11, ['*', ['get', 'w'], 1], 15, ['*', ['get', 'w'], 3.2]],
        'line-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 1, ['get', 'o']],
        'line-color-transition': { duration: 500 },
      },
    })
    map.addLayer({
      id: 'dig-check', type: 'line', source: 'dig-check', layout: { ...hidden, 'line-cap': 'round' },
      paint: { 'line-color': TRENCH.check, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 4, 15, 12] },
    })
    map.addLayer({
      id: 'dig-flood-pulse', type: 'circle', source: 'dig-flood', layout: hidden,
      paint: { 'circle-radius': 10, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': TRENCH.flood, 'circle-stroke-width': 2, 'circle-stroke-opacity': 0.6 },
    })
    map.addLayer({
      id: 'dig-flood', type: 'circle', source: 'dig-flood', layout: hidden,
      paint: { 'circle-radius': 5, 'circle-color': TRENCH.flood, 'circle-stroke-color': '#080B12', 'circle-stroke-width': 2 },
    })

    let hoverId: string | null = null
    let hoverSrc: string | null = null
    const clearHover = () => {
      if (hoverId && hoverSrc) map.setFeatureState({ source: hoverSrc, id: hoverId }, { hover: false })
      hoverId = null; hoverSrc = null
    }
    const move = (src: string, kind: DigHover['kind'], key: string) => (e: MapMouseEvent & { features?: { properties: Record<string, unknown> }[] }) => {
      const id = e.features?.[0]?.properties?.[key] as string | undefined
      if (!id) return
      if (hoverId !== id) { clearHover(); hoverId = id; hoverSrc = src; map.setFeatureState({ source: src, id }, { hover: true }) }
      map.getCanvas().style.cursor = 'pointer'
      cb.current.onHover({ kind, id, x: e.point.x, y: e.point.y })
    }
    const leave = () => { clearHover(); map.getCanvas().style.cursor = ''; cb.current.onHover(null) }
    map.on('mousemove', 'dig-trench', move('dig-trenches', 'permit', 'id'))
    map.on('mouseleave', 'dig-trench', leave)
    map.on('mousemove', 'dig-roads', move('dig-roads', 'road', 'sid'))
    map.on('mousemove', 'dig-tender-case', (e) => {
      if (map.queryRenderedFeatures(e.point, { layers: ['dig-trench'] }).length) return
      move('dig-tenders', 'tender', 'i')(e)
    })
    map.on('mouseleave', 'dig-tender-case', leave)
    // hexagons: the real record for that place (new wards have no score, so this is all they show)
    map.on('mousemove', 'dig-hex-3d', (e) => {
      if (map.queryRenderedFeatures(e.point, { layers: ['dig-trench', 'dig-tender-case', 'dig-flood'] }).length) return
      const id = (e.features?.[0] as { id?: string | number } | undefined)?.id
      if (id == null) return
      if (hoverId && hoverSrc !== 'hexes') clearHover()
      cb.current.onHover({ kind: 'hex', id: String(id), x: e.point.x, y: e.point.y })
    })
    map.on('mouseleave', 'dig-hex-3d', leave)
    map.on('mouseleave', 'dig-roads', leave)
    map.on('click', 'dig-trench', (e) => {
      const id = e.features?.[0]?.properties?.id as string | undefined
      const pm = id ? cb.current.w.byId.get(id) : undefined
      if (pm) cb.current.onPickPermit(pm)
    })
    map.on('click', 'dig-roads', (e) => {
      const sid = e.features?.[0]?.properties?.sid as string | undefined
      const r = sid ? cb.current.w.roads.find((x) => x.sid === sid) : undefined
      if (r) cb.current.onPickRoad(r)
    })
    added.current = true
  }, [map, w])

  // ---- show / hide, camera tilt -----------------------------------------------------------------
  useEffect(() => {
    if (!map || !added.current) return
    const vis = (id: string, v: boolean) => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none')
    for (const id of LAYERS) vis(id, p.on && (id === 'dig-roads' || id === 'dig-check' ? p.checking : id === 'dig-hex-3d' ? !p.checking : true))
    vis('hex-fill', !p.on)
    map.easeTo({ pitch: p.on ? 48 : 0, bearing: p.on ? -14 : 0, duration: 1400 })
  }, [map, p.on, p.checking])

  // ---- hex heights -------------------------------------------------------------------------------
  useEffect(() => {
    if (!map || !added.current) return
    for (const [h, v] of Object.entries(p.heights)) map.setFeatureState({ source: 'hexes', id: h }, { h: v })
  }, [map, p.heights])

  // ---- trench states on the scrubbed date ------------------------------------------------------
  useEffect(() => {
    if (!map || !added.current) return
    const monsoon = p.date > w.summary.cutoff
    const mergedMembers = new Set(w.clusters.filter((c) => p.merged.has(c.id)).flatMap((c) => c.members))
    const sel = new Set(w.clusters.find((c) => c.id === p.selCluster)?.members ?? (p.selPermit ? [p.selPermit] : []))
    const fc: FeatureCollection<MultiLineString> = {
      type: 'FeatureCollection',
      features: w.current.map((x) => {
        const open = openOn(x, p.date)
        let c = TRENCH.solo, o = 0.95, width = open ? 1.6 : 1
        if (mergedMembers.has(x.id)) { c = TRENCH.merged; o = open ? 1 : 0.4 }
        else if (!open) { c = x.start > p.date ? TRENCH.future : TRENCH.done; o = x.start > p.date ? 0.55 : 0.7 }
        else if (monsoon) c = TRENCH.flood
        else if (x.redig_new_road || x.status === 'overdue') c = TRENCH.redig
        else if (clusterMembers.has(x.id)) c = TRENCH.clash
        if (sel.has(x.id)) width *= 1.5
        return { type: 'Feature', properties: { id: x.id, c, o, w: width }, geometry: { type: 'MultiLineString', coordinates: x.paths } }
      }),
    }
    ;(map.getSource('dig-trenches') as GeoJSONSource).setData(fc)
    ;(map.getSource('dig-sel') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: w.current.filter((x) => sel.has(x.id)).map((x) => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: x.paths } })),
    })
  }, [map, w, p.date, p.merged, p.selCluster, p.selPermit, clusterMembers])

  useEffect(() => {
    if (!map || !added.current) return
    ;(map.getSource('dig-check') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: p.checkRoads.map((r) => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: r.paths } })),
    })
  }, [map, p.checkRoads])

  // ---- pulse the flood spots -----------------------------------------------------------------------
  useEffect(() => {
    if (!map || !added.current || !p.on || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const k = ((now - t0) / 1600) % 1
      map.setPaintProperty('dig-flood-pulse', 'circle-radius', 6 + k * 22)
      map.setPaintProperty('dig-flood-pulse', 'circle-stroke-opacity', 0.7 * (1 - k))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [map, p.on])

  // ---- fly to the selection --------------------------------------------------------------------
  useEffect(() => {
    if (!map || !p.on) return
    const c = w.clusters.find((x) => x.id === p.selCluster)
    const paths = c ? c.members.flatMap((m) => w.byId.get(m)!.paths) : p.selPermit ? w.byId.get(p.selPermit)?.paths ?? [] : p.checkRoads.length ? p.checkRoads.flatMap((r) => r.paths) : p.focus ?? []
    const pts = paths.flat()
    if (!pts.length) return
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1])
    map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], {
      padding: { top: 140, bottom: 200, left: 120, right: 120 }, maxZoom: 15.2, pitch: 52, bearing: -14, duration: 1600,
    })
  }, [map, p.on, p.selCluster, p.selPermit, p.checkRoads, p.focus, w])

  return null
}
