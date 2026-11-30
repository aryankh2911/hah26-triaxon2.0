import type { LayerFile, SiteTimes, TimeKey, TransitMetrics } from '../types'
import { accessFromSites, networkStats, type HexAccess } from '../transit/accessibility'
import type { Intervention } from './interventions'

export type Scope = 'hex' | 'ward' | 'all'

export interface SimulationInput {
  transit: LayerFile<TransitMetrics>
  hexIndex: Record<string, { ward: string }>
  target: string
  scope: Scope
  intervention: Intervention
  param: number
}

export interface SimulationResult {
  time: TimeKey
  hexes: string[]
  before: HexAccess
  after: HexAccess
  /** simulated site times per hex in scope, used to preview on the map */
  overrides: Record<string, Record<string, SiteTimes>>
  scopeTripsBefore: { trips: number; unreachable: number }
  scopeTripsAfter: { trips: number; unreachable: number }
  /** auto fares (₹, real values from the pipeline) no longer needed for one trip to each newly reached site */
  autoFaresAvoided: number
  networkUnreachablePctBefore: number
  networkUnreachablePctAfter: number
}

/** Swap this for a backend-backed implementation later; the UI only depends on this signature. */
export type SimulationEngine = (input: SimulationInput) => SimulationResult | null

export const runDemoSimulation: SimulationEngine = ({ transit, hexIndex, target, scope, intervention, param }) => {
  const t = intervention.time
  const targetWard = hexIndex[target]?.ward
  const hexes = Object.keys(transit).filter((h) =>
    scope === 'all' ? true : scope === 'ward' ? hexIndex[h]?.ward === targetWard : h === target)
  if (!hexes.length || !transit[target]?.metrics?.sites) return null

  const overrides: Record<string, Record<string, SiteTimes>> = {}
  let tb = 0, ub = 0, ua = 0, fares = 0
  for (const h of hexes) {
    const sites = transit[h]?.metrics?.sites
    if (!sites) continue
    const next: Record<string, SiteTimes> = {}
    for (const [name, s] of Object.entries(sites)) {
      const v = intervention.apply(s, param)
      next[name] = { ...s, [`min_${t}`]: v }
    }
    overrides[h] = next
    const b = accessFromSites(sites, t)!
    const a = accessFromSites(next, t)!
    tb += b.total; ub += b.unreachable; ua += a.unreachable
    if (t === '0030') {
      for (const [name, s] of Object.entries(sites)) {
        const was = b.sites.find((x) => x.name === name)?.min
        const now = a.sites.find((x) => x.name === name)?.min
        if (was == null && now != null) fares += s.auto_fare_0030_inr ?? 0
      }
    }
  }

  const before = accessFromSites(transit[target].metrics.sites, t)!
  const after = accessFromSites(overrides[target], t)!
  const netBefore = networkStats(transit, t)
  const netAfter = networkStats(transit, t, overrides)
  return {
    time: t,
    hexes,
    before,
    after,
    overrides,
    scopeTripsBefore: { trips: tb, unreachable: ub },
    scopeTripsAfter: { trips: tb, unreachable: ua },
    autoFaresAvoided: fares,
    networkUnreachablePctBefore: netBefore?.unreachablePct ?? 0,
    networkUnreachablePctAfter: netAfter?.unreachablePct ?? 0,
  }
}
