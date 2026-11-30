// Per-departure-time accessibility derived from layer_transit.json → metrics.sites.
// Nothing here replaces the team's transit `score`; it only reads the per-site travel times
// the pipeline already computed and summarises them for a single departure time.
import type { HexInfo, LayerFile, SiteTimes, TimeKey, TransitMetrics } from '../types'

/** Analysis window used by the pipeline (travel_time.py: 3-hour cap). */
export const WINDOW_MIN = 180
/** Threshold for the map's accessibility measure: job sites reachable within an hour. */
export const GOOD_TRIP_MIN = 60

export type AccessCategory = 'good' | 'moderate' | 'poor' | 'severe' | 'unserved' | 'nodata'

export const CATEGORY_META: Record<AccessCategory, { label: string; color: string; range: string }> = {
  good: { label: 'Good', color: '#43C98B', range: '≥ 80% of sites' },
  moderate: { label: 'Moderate', color: '#E8C547', range: '60–79%' },
  poor: { label: 'Poor', color: '#F08A45', range: '40–59%' },
  severe: { label: 'Severe', color: '#EF5350', range: '< 40%' },
  unserved: { label: 'No stop nearby', color: '#6B5E8A', range: 'no stop ≤ 1.2 km, any hour' },
  nodata: { label: 'No data', color: '#3A4556', range: 'not in transit output' },
}

/** Share of job sites reachable within 60 min (for 20 sites: 16 / 12 / 8, as before). */
export function categoryFor(within60: number | null, total: number): AccessCategory {
  if (within60 == null || !total) return 'nodata'
  const share = within60 / total
  if (share >= 0.8) return 'good'
  if (share >= 0.6) return 'moderate'
  if (share >= 0.4) return 'poor'
  return 'severe'
}

export function minutesAt(s: SiteTimes, t: TimeKey): number | null {
  const v = s[`min_${t}` as const]
  return typeof v === 'number' && v <= WINDOW_MIN ? v : null
}

export interface SiteAccess {
  name: string
  min: number | null
  midday: number | null
  fare0030: number | null
}

export interface HexAccess {
  total: number
  reachable: number
  unreachable: number
  within60: number
  medianMin: number | null
  middayMedianMin: number | null
  category: AccessCategory
  /** no job site reachable even at 11:00: no stop within walking distance (uninhabited land or a feed gap) */
  unserved: boolean
  sites: SiteAccess[]
}

const median = (xs: number[]): number | null => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** stopsWithinWalk: the pipeline's metrics.stops_within_walk when present (0 = no transit stop nearby). */
export function accessFromSites(sites: Record<string, SiteTimes> | undefined, t: TimeKey, stopsWithinWalk?: unknown): HexAccess | null {
  if (!sites || !Object.keys(sites).length) return null
  const list: SiteAccess[] = Object.entries(sites).map(([name, s]) => ({
    name,
    min: minutesAt(s, t),
    midday: minutesAt(s, '1100'),
    fare0030: typeof s.auto_fare_0030_inr === 'number' ? s.auto_fare_0030_inr : null,
  }))
  const reached = list.filter((s) => s.min != null).map((s) => s.min as number)
  const within60 = reached.filter((m) => m <= GOOD_TRIP_MIN).length
  const unserved = typeof stopsWithinWalk === 'number' ? stopsWithinWalk === 0 : list.every((s) => s.midday == null)
  return {
    total: list.length,
    reachable: reached.length,
    unreachable: list.length - reached.length,
    within60,
    medianMin: median(reached),
    middayMedianMin: median(list.filter((s) => s.midday != null).map((s) => s.midday as number)),
    category: unserved ? 'unserved' : categoryFor(within60, list.length),
    unserved,
    sites: list,
  }
}

export function hexAccess(transit: LayerFile<TransitMetrics> | null, h3: string, t: TimeKey): HexAccess | null {
  const m = transit?.[h3]?.metrics
  return accessFromSites(m?.sites, t, m?.stops_within_walk)
}

export interface NetworkStats {
  time: TimeKey
  hexes: number
  /** hexes with no transit at any hour; shown on the map but left out of every figure here */
  unservedHexes: number
  sites: number
  trips: number
  unreachableTrips: number
  unreachablePct: number
  medianOfMedians: number | null
  middayMedianOfMedians: number | null
  categoryCounts: Record<AccessCategory, number>
  worst: { h3: string; access: HexAccess; score: number | null } | null
  /** All hexes tied with the worst unreachable count (for honest "N hexes" phrasing). */
  worstTies: string[]
}

export function networkStats(
  transit: LayerFile<TransitMetrics> | null,
  t: TimeKey,
  overrides?: Record<string, Record<string, SiteTimes>>,
): NetworkStats | null {
  if (!transit) return null
  let trips = 0, unreachable = 0
  const meds: number[] = [], midMeds: number[] = []
  const counts: Record<AccessCategory, number> = { good: 0, moderate: 0, poor: 0, severe: 0, unserved: 0, nodata: 0 }
  let unservedHexes = 0
  let worst: NetworkStats['worst'] = null
  const siteNames = new Set<string>()
  const perHex: { h3: string; a: HexAccess; score: number | null }[] = []
  for (const [h3, rec] of Object.entries(transit)) {
    const a = accessFromSites(overrides?.[h3] ?? rec.metrics?.sites, t, rec.metrics?.stops_within_walk)
    if (!a) { counts.nodata++; continue }
    if (a.unserved) { counts.unserved++; unservedHexes++; continue }
    Object.keys(rec.metrics?.sites ?? {}).forEach((n) => siteNames.add(n))
    trips += a.total
    unreachable += a.unreachable
    if (a.medianMin != null) meds.push(a.medianMin)
    if (a.middayMedianMin != null) midMeds.push(a.middayMedianMin)
    counts[a.category]++
    perHex.push({ h3, a, score: rec.score })
    const better = !worst
      || a.unreachable > worst.access.unreachable
      || (a.unreachable === worst.access.unreachable && a.within60 < worst.access.within60)
      || (a.unreachable === worst.access.unreachable && a.within60 === worst.access.within60 && (rec.score ?? 0) > (worst.score ?? 0))
    if (better) worst = { h3, access: a, score: rec.score }
  }
  const w = worst as NetworkStats['worst']
  const worstTies = w ? perHex.filter((p) => p.a.unreachable === w.access.unreachable && (w.access.unreachable > 0 || p.a.within60 === w.access.within60)).map((p) => p.h3) : []
  return {
    time: t,
    hexes: perHex.length,
    unservedHexes,
    sites: siteNames.size,
    trips,
    unreachableTrips: unreachable,
    unreachablePct: trips ? (unreachable / trips) * 100 : 0,
    medianOfMedians: median(meds),
    middayMedianOfMedians: median(midMeds),
    categoryCounts: counts,
    worst: w,
    worstTies,
  }
}

/** Short place descriptor: "K-East (Andheri E) · near SEEPZ (Andheri E)". */
export function placeName(info: HexInfo | undefined): string {
  if (!info) return 'Unknown area'
  return info.wardLabel
}

export function nearLabel(info: HexInfo | undefined): string | null {
  if (!info?.nearest || info.nearest.km > 2.5) return null
  return `near ${info.nearest.name.replace(/\s*\(.*\)$/, '')} (${info.nearest.km.toFixed(1)} km)`
}

const fmtMin = (m: number) => `${Math.round(m)} min`
const short = (n: string) => n.replace(/\s*\(.*\)$/, '')
const listNames = (ns: string[]) => ns.length <= 1 ? ns.join('') : `${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]}`

/**
 * Plain-English explanation generated from the selected hexagon's own numbers.
 * Written for officials, not engineers.
 */
export function explainTransit(info: HexInfo | undefined, a: HexAccess, t: TimeKey): string[] {
  const where = info ? `This part of ${info.wardLabel}` : 'This neighbourhood'
  const out: string[] = []
  if (a.unserved) {
    return [
      'The timetable data has no bus, train or metro stop within 1.2 km of this hexagon, at any hour.',
      'That usually means nobody lives here (mangroves, creeks, forest), but it can also be a gap in the community bus feed, as in the Madh/Marve fishing villages, which BEST does serve.',
      'It is left out of every headline figure until someone checks it on the ground.',
    ]
  }
  if (t === '0030') {
    if (a.unreachable === 0) {
      out.push(`${where} keeps a working public-transport link after midnight: all ${a.total} job sites can be reached within three hours of leaving at 00:30.`)
    } else {
      const stranded = a.sites.filter((s) => s.min == null).sort((x, y) => (y.fare0030 ?? 0) - (x.fare0030 ?? 0))
      const examples = stranded.slice(0, 2).map((s) => short(s.name))
      const maxFare = stranded.reduce((m, s) => Math.max(m, s.fare0030 ?? 0), 0)
      const share = a.unreachable / a.total
      const severity = share >= 0.6 ? 'is effectively cut off' : share >= 0.3 ? 'loses most of its night connections' : 'loses some night connections'
      out.push(`At 00:30, ${where.charAt(0).toLowerCase()}${where.slice(1)} ${severity}: public transport cannot reach ${a.unreachable} of ${a.total} job sites within three hours, including ${listNames(examples)}.`)
      if (maxFare > 0) out.push(`A night-shift worker without a bus or train would pay up to ₹${maxFare.toLocaleString('en-IN')} for an auto-rickshaw, one way.`)
      const reach = a.sites.filter((s) => s.min != null).sort((x, y) => (x.min ?? 0) - (y.min ?? 0))
      if (reach.length && reach.length <= 6) out.push(`Only ${listNames(reach.map((s) => short(s.name)))} ${reach.length === 1 ? 'remains' : 'remain'} reachable — mostly destinations close by.`)
    }
  } else if (t === '0500') {
    const slow = a.sites.filter((s) => s.min != null && s.midday != null)
      .map((s) => ({ ...s, extra: (s.min as number) - (s.midday as number) }))
      .sort((x, y) => y.extra - x.extra)[0]
    out.push(a.unreachable === 0
      ? `At 05:00 every one of the ${a.total} job sites can be reached by public transport — trains start around 04:00 — but trips are slower than at midday.`
      : `At 05:00, ${a.unreachable} of ${a.total} job sites cannot be reached within three hours.`)
    if (a.medianMin != null && a.middayMedianMin != null) out.push(`The typical early-shift trip takes ${fmtMin(a.medianMin)}, against ${fmtMin(a.middayMedianMin)} at 11:00.`)
    if (slow && slow.extra >= 5) out.push(`The worst delay is to ${short(slow.name)}: ${fmtMin(slow.min as number)} instead of ${fmtMin(slow.midday as number)}.`)
  } else {
    out.push(`At 11:00, the city's best-served hour, ${a.reachable} of ${a.total} job sites are reachable and ${a.within60} are within an hour.`)
    if (a.medianMin != null) out.push(`The typical trip takes ${fmtMin(a.medianMin)}. This is the baseline the 05:00 and 00:30 trips are compared against.`)
  }
  if (a.category === 'severe' && t !== '1100') out.push(`Only ${a.within60} of ${a.total} job sites are within an hour by public transport, which is why this area is marked severe.`)
  return out
}
