// Projects the project's real ward boundaries and hexagons into screen space through the live MapLibre map
// sitting under the intro, so the intro's drawing lines up exactly with the dashboard map it fades into.
import type { Map as MLMap } from 'maplibre-gl'
import type { Position } from 'geojson'
import type { AppData } from '../../types'

export interface ScreenGeo {
  wards: { ward: string; d: string }[]
  hexes: { h3: string; d: string }[]
  grid: { d: string; label: string; lx: number; ly: number; axis: 'lat' | 'lon' }[]
}

export function projectGeo(map: MLMap, data: AppData): ScreenGeo | null {
  const canvas = map.getCanvas()
  const r = canvas.getBoundingClientRect()
  if (!r.width || !r.height) return null
  const P = (c: Position) => {
    const p = map.project([c[0], c[1]] as [number, number])
    return [r.left + p.x, r.top + p.y] as const
  }
  const path = (ring: Position[], step = 1) => {
    let d = ''
    for (let i = 0; i < ring.length; i += step) {
      const [x, y] = P(ring[i])
      d += `${d ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
    }
    return d + 'Z'
  }

  const wards = (data.wards?.features ?? []).map((f) => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
    const d = polys.map((rings) => {
      const outer = rings[0]
      return path(outer, Math.max(1, Math.floor(outer.length / 500)))
    }).join('')
    return { ward: f.properties.ward, d }
  })

  const hexes = (data.areas?.features ?? []).map((f) => ({ h3: f.properties.h3_id, d: path(f.geometry.coordinates[0]) }))

  // graticule every 0.05° across the area actually shown
  const b = map.getBounds()
  const step = 0.05
  const grid: ScreenGeo['grid'] = []
  for (let lat = Math.ceil(b.getSouth() / step) * step; lat <= b.getNorth(); lat += step) {
    const [x1, y] = P([b.getWest(), lat]); const [x2] = P([b.getEast(), lat])
    grid.push({ d: `M${x1.toFixed(1)} ${y.toFixed(1)}L${x2.toFixed(1)} ${y.toFixed(1)}`, label: `${lat.toFixed(2)}°N`, lx: x1 + 6, ly: y - 4, axis: 'lat' })
  }
  for (let lon = Math.ceil(b.getWest() / step) * step; lon <= b.getEast(); lon += step) {
    const [x, y1] = P([lon, b.getNorth()]); const [, y2] = P([lon, b.getSouth()])
    grid.push({ d: `M${x.toFixed(1)} ${y1.toFixed(1)}L${x.toFixed(1)} ${y2.toFixed(1)}`, label: `${lon.toFixed(2)}°E`, lx: x + 4, ly: y1 + 14, axis: 'lon' })
  }
  return { wards, hexes, grid }
}
