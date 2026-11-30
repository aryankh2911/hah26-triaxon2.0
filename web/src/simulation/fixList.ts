// Ward fix-list: where in a ward would one intervention reconnect the most job sites?
// Uses the same transparent demonstration rules as the What-If panel (interventions.ts), applied to each
// hexagon's real per-site travel times. Hypothetical: it ranks places, it does not model real bus routes.
import type { AppData } from '../types'
import { accessFromSites } from '../transit/accessibility'
import { haversineKm } from '../data/geo'
import type { Intervention } from './interventions'

export interface FixEntry {
  h3: string
  /** readable place label: nearest rail/metro station, else nearest job site, else the hex id */
  place: string
  /** job sites unreachable at the intervention's time, before */
  strandedBefore: number
  /** job sites that become reachable */
  gained: number
  /** average minutes to the newly reachable sites after the intervention (shorter = more useful fix) */
  avgNewMin: number | null
  total: number
  population: number | null
}

export interface WardFixList {
  ward: string
  entries: FixEntry[]
  /** places in the ward where the intervention gains anything */
  placesHelped: number
  /** unreachable trips across the ward before and after applying the intervention everywhere in it */
  wardStrandedBefore: number
  wardStrandedAfter: number
  wardTrips: number
}

/** Nearest named rail/metro station from the optional network file, within 5 km. */
export function nearestStation(data: AppData, at: [number, number]): { name: string; km: number } | null {
  let best: { name: string; km: number } | null = null
  for (const f of data.network?.features ?? []) {
    if (f.properties.kind !== 'station' || f.geometry.type !== 'Point' || !f.properties.name) continue
    const km = haversineKm(at, f.geometry.coordinates as [number, number])
    if (!best || km < best.km) best = { name: f.properties.name, km }
  }
  return best && best.km <= 5 ? best : null
}

export function placeLabel(data: AppData, h3: string): string {
  const info = data.hexIndex[h3]
  if (!info) return h3
  const st = nearestStation(data, info.centroid)
  // the distance itself is informative: far-from-station places are often the stranded ones
  if (st) return st.km <= 1.5 ? `near ${st.name} station` : `${st.km.toFixed(1)} km from ${st.name} station`
  if (info.nearest && info.nearest.km < 2.5) return `near ${info.nearest.name.replace(/\s*\(.*\)$/, '')}`
  return h3
}

export function wardFixList(data: AppData, ward: string, iv: Intervention, param: number, top = 5): WardFixList | null {
  if (!data.transit) return null
  const t = iv.time
  const all: Omit<FixEntry, 'place'>[] = []
  let before = 0, after = 0, trips = 0
  for (const [h3, info] of Object.entries(data.hexIndex)) {
    if (info.ward !== ward) continue
    const m = data.transit[h3]?.metrics
    const a = accessFromSites(m?.sites, t, m?.stops_within_walk)
    if (!m?.sites || !a || a.unserved) continue
    const next = Object.fromEntries(Object.entries(m.sites).map(([n, s]) => [n, { ...s, [`min_${t}`]: iv.apply(s, param) }]))
    const b = accessFromSites(next, t)!
    trips += a.total; before += a.unreachable; after += b.unreachable
    const gained = a.unreachable - b.unreachable
    if (gained <= 0) continue
    const newly = b.sites.filter((s) => s.min != null && a.sites.find((x) => x.name === s.name)?.min == null).map((s) => s.min as number)
    all.push({
      h3, strandedBefore: a.unreachable, gained, total: a.total, population: info.population,
      avgNewMin: newly.length ? newly.reduce((x, y) => x + y, 0) / newly.length : null,
    })
  }
  // most sites reconnected first; ties: more residents (where known), then shorter reconnected trips
  all.sort((x, y) => (y.gained - x.gained) || ((y.population ?? 0) - (x.population ?? 0)) || ((x.avgNewMin ?? 999) - (y.avgNewMin ?? 999)))
  return {
    ward,
    entries: all.slice(0, top).map((e) => ({ ...e, place: placeLabel(data, e.h3) })),
    placesHelped: all.length,
    wardStrandedBefore: before, wardStrandedAfter: after, wardTrips: trips,
  }
}
