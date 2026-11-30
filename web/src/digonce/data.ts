// Dig-once detail data (pipelines/digonce → data/out/digonce, copied to public/data by sync-data).
// Every file is optional: the app keeps working without them and the dig-once mode says so.

export type LngLat = [number, number]
export type AgencyId = 'mgl' | 'aeml' | 'telecom' | 'bmc_hyd' | 'bmc_swd' | 'mmrda' | 'bmc_rd'

export interface Agency { name: string; utility: string; color: string; depth_m: number }

export interface Permit {
  id: string; agency: AgencyId; agency_name: string; utility: string; season: 'current' | 'last'
  story: string | null; start: string; planned_end: string; actual_end: string | null; duration_d: number
  approval: 'normal' | 'deemed'; side: string; contractor: string; depth_m: number
  status: 'planned' | 'active' | 'overdue' | 'completed'
  concreted_on: string | null; segment_ids: string[]; road: string; ward: string; hw: string; length_m: number
  surface: 'cc' | 'asphalt'; reinstate_inr: number; crosses_cutoff: boolean; starts_after_freeze: boolean
  p_open_cutoff: number; months_since_concreted: number | null; redig_new_road: boolean
  shops: number; schools: number; health: number; bus_stops_blocked: number; ambulance_route: boolean
  residents_250m: number; detour_m: number; strike: string[]; pipe_m: number; shop_days: number
  people_days: number; overdue_days: number; settlement_watch: boolean; poor_air_days: number
  known_lines: string[]; drain_risk: string | null; exam_clash: boolean
  spare_duct: { future_digs: number; future_ids: string[]; savings_inr: number } | null
  late: boolean; overrun_d: number | null
  cluster: string | null
  paths: LngLat[][]
}

export interface Cluster {
  id: string; members: string[]; agencies: AgencyId[]; roads: string[]; wards: string[]; segment_ids: string[]
  windows: [string, string][]; span_days: number; trench_m: number; dup_m: number; surface: 'cc' | 'asphalt'
  savings_inr: number; savings_low_inr: number; savings_high_inr: number; closure_days_saved: number
  shop_days_saved: number; people_days_saved: number; redig_new_road: boolean; crosses_cutoff_now: number
  p_open_cutoff_now: number
  merged: { order: string[]; start: string; end: string; duration_d: number; p_open_cutoff: number; shared_trench: boolean; compat_blocks: string[] }
  stories: string[]; hex_shares: Record<string, number>
  spare_ducts?: { future_digs: number; savings_inr: number } | null
}

export interface Pair { a: string; b: string; gap_d: number; ov50: number; ov100: number; need: number; road_first: boolean }

export interface Road {
  sid: string; name: string | null; hw: string; ward: string; len_m: number; concreted_on: string | null
  near: string[]; pipe_m: number; shops: number; residents: number; schools: number
  known_lines: string[]; flood_spot: string | null; paths: LngLat[][]
}

export interface Ctx { kind: 'metro' | 'pipeline' | 'school' | 'health' | 'bus_stop'; name: string | null; paths?: LngLat[][]; point?: LngLat }

export interface Contractor { name: string; past_digs: number; late: number; late_share: number; median_overrun_d: number; overdue_now: number; this_season: number }
export interface FloodSpot { name: string; lnglat: LngLat; ward?: string; source?: string }

export interface Summary {
  as_of: string; season_start: string; cutoff: string; freeze: string; days_to_cutoff: number; simulated: boolean
  kpis: Record<string, number>
  aqi: Record<string, { pm10_mean: number | null; pm10_max_day?: number; days_over_limit: number; days: number; live: boolean; source?: string }>
  wards: Record<string, string>; agencies: Record<AgencyId, Agency>
  compat: Record<string, string>
  rates: { reinstate_inr_per_m: Record<string, number>; excavation_inr_per_m: number; merged_duration_factor: number; overrun_median: number; overrun_sigma: number; redig_months: number }
  stories: string[]; sources: Record<string, string>; bbox: [number, number, number, number]; population_source: string
  contractors: Contractor[]; flood_spots: FloodSpot[]; exam_window: [string, string]; drain_watch: [string, string]
  ducts: { count: number; inr_per_m: number; future_seasons: number }
}

export interface BillItem { key: 'fiscal' | 'dig' | 'transit'; label: string; inr_per_year: number; basis: string; simulated: boolean }
export interface BillRecord { total_inr_per_year: number; per_resident_inr: number; items: BillItem[]; complete: boolean }

/** Real per-hex signals (pipelines/digonce/real_signals.py); null = that source isn't fetched for the ward yet */
export interface Signal {
  ward: string; tender_road_m: number; tender_roads: string[]; tender_roads_named_in_ward: number; tenders: string[]
  trunk_pipeline_m: number | null; metro_works_m: number | null; schools_on_main_roads: number | null
  flood_spot: string | null; osm_fetched: boolean
}
export interface TenderRoad { road: string; tender: string; tender_date: string; ward: string; osm_name: string; side_strips?: boolean; paths: LngLat[][] }
export interface RecordRoad { tender: string; road: string; status: string; osm_name: string | null; length_m: number | null }
export interface WardRecord {
  tenders: Record<string, { date: string; url: string }>
  roads: RecordRoad[]
  flood_spots: { name: string; lnglat: LngLat; precision: string; note: string; source: string }[]
}
export interface DigWorld {
  summary: Summary; permits: Permit[]; current: Permit[]; byId: Map<string, Permit>
  clusters: Cluster[]; pairs: Pair[]; roads: Road[]; ctx: Ctx[]
  bill: Record<string, BillRecord> | null
  /** real records (optional files): BMC tender roads placed on OSM, per-hex signals, ward-by-ward sources */
  tenders: TenderRoad[]; signals: Record<string, Signal> | null; records: Record<string, WardRecord> | null
}

type Geo = { type: string; coordinates: unknown }
function toPaths(g: Geo): LngLat[][] {
  if (g.type === 'LineString') return [g.coordinates as LngLat[]]
  if (g.type === 'MultiLineString') return g.coordinates as LngLat[][]
  return []
}

const BASE = `${import.meta.env.BASE_URL}data/`
async function json<T>(path: string): Promise<T> {
  const r = await fetch(BASE + path, { cache: 'no-cache' })
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
  const text = await r.text()
  if (text.trimStart().startsWith('<')) throw new Error(`${path}: not found`)
  return JSON.parse(text) as T
}

export async function loadDigWorld(): Promise<DigWorld> {
  type FC<P> = { features: { properties: P; geometry: Geo }[] }
  const [summary, permitsFc, clusterFile, roadsFc, ctxFc, bill, tenderFc, signals, records] = await Promise.all([
    json<Summary>('digonce/summary.json'),
    json<FC<Omit<Permit, 'paths'>>>('digonce/permits.geojson'),
    json<{ clusters: Cluster[]; pairs: Pair[] }>('digonce/clusters.json'),
    json<FC<Omit<Road, 'paths'>>>('digonce/roads.geojson'),
    json<FC<Omit<Ctx, 'paths' | 'point'>>>('digonce/context.geojson'),
    json<Record<string, BillRecord>>('invisible_bill.json').catch(() => null),
    json<FC<Omit<TenderRoad, 'paths'>>>('digonce/tender_roads.geojson').catch(() => null),
    json<Record<string, Signal>>('digonce/signals.json').catch(() => null),
    json<Record<string, WardRecord>>('digonce/records.json').catch(() => null),
  ])
  const permits: Permit[] = permitsFc.features.map((f) => ({ ...f.properties, paths: toPaths(f.geometry) }))
  return {
    summary, permits, current: permits.filter((p) => p.season === 'current'),
    byId: new Map(permits.map((p) => [p.id, p])), clusters: clusterFile.clusters, pairs: clusterFile.pairs,
    roads: roadsFc.features.map((f) => ({ ...f.properties, paths: toPaths(f.geometry) })),
    ctx: ctxFc.features.map((f) =>
      f.geometry.type === 'Point' ? { ...f.properties, point: f.geometry.coordinates as LngLat } : { ...f.properties, paths: toPaths(f.geometry) }),
    bill,
    tenders: tenderFc ? tenderFc.features.map((f) => ({ ...f.properties, paths: toPaths(f.geometry) })) : [],
    signals, records,
  }
}

// ------------------------------------------------------------------------------------------ format
export const DAY = 86_400_000
export const d = (iso: string) => new Date(iso + 'T00:00:00Z')
export const iso = (t: Date) => t.toISOString().slice(0, 10)
export const addDays = (isoDate: string, n: number) => iso(new Date(d(isoDate).getTime() + n * DAY))
export const daysBetween = (a: string, b: string) => Math.round((d(b).getTime() - d(a).getTime()) / DAY)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const fmtDate = (s: string) => { const t = d(s); return `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}` }
export const fmtDateY = (s: string) => { const t = d(s); return `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]} ${t.getUTCFullYear()}` }

/** Indian grouping: 12,34,567 */
export const num = (n: number) => Math.round(n).toLocaleString('en-IN')
export function inr(n: number): string {
  if (Math.abs(n) >= 1e7) return `₹${(n / 1e7).toLocaleString('en-IN', { minimumFractionDigits: n >= 1e8 ? 1 : 2, maximumFractionDigits: n >= 1e8 ? 1 : 2 })} cr`
  if (Math.abs(n) >= 1e5) return `₹${(n / 1e5).toFixed(1)} lakh`
  return `₹${num(n)}`
}

export const SHORT_AGENCY: Record<AgencyId, string> = {
  mgl: 'MGL gas', aeml: 'Adani power', telecom: 'Telecom fibre', bmc_hyd: 'BMC water',
  bmc_swd: 'BMC sewer', mmrda: 'Metro diversion', bmc_rd: 'BMC road works',
}

/** Is the trench open on date t? Overdue digs stay open until fixed. */
export function openOn(p: Permit, t: string): boolean {
  if (p.start > t) return false
  if (p.status === 'overdue') return true
  return t <= p.planned_end
}

/** Sum of the Invisible Bill across all hexes (Aryan's bill.py), by item. */
export function billTotals(bill: Record<string, BillRecord> | null) {
  if (!bill) return null
  const out = { total: 0, fiscal: 0, dig: 0, transit: 0, digSimulated: false }
  for (const r of Object.values(bill)) {
    out.total += r.total_inr_per_year
    for (const it of r.items) { out[it.key] += it.inr_per_year; if (it.key === 'dig' && it.simulated) out.digSimulated = true }
  }
  return out
}
