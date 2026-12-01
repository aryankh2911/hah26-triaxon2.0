// Types and loaders for the dig-once pipeline outputs (data/out, served at "/").

export type LngLat = [number, number];
export type AgencyId = "mgl" | "aeml" | "telecom" | "bmc_hyd" | "bmc_swd" | "mmrda" | "bmc_rd";

export interface Agency { name: string; utility: string; color: string; depth_m: number }

export interface Permit {
  id: string; agency: AgencyId; agency_name: string; utility: string; season: "current" | "last";
  story: string | null; start: string; planned_end: string; duration_d: number; approval: "normal" | "deemed";
  side: string; contractor: string; depth_m: number; status: "planned" | "active" | "overdue" | "completed";
  concreted_on: string | null; segment_ids: string[]; road: string; ward: string; hw: string; length_m: number;
  surface: "cc" | "asphalt"; reinstate_inr: number; crosses_cutoff: boolean; starts_after_freeze: boolean;
  p_open_cutoff: number; months_since_concreted: number | null; redig_new_road: boolean;
  shops: number; schools: number; health: number; bus_stops_blocked: number; ambulance_route: boolean;
  residents_250m: number; detour_m: number; strike: string[]; pipe_m: number; shop_days: number;
  people_days: number; overdue_days: number; settlement_watch: boolean; poor_air_days: number;
  cluster: string | null;
  paths: LngLat[][];
}

export interface Cluster {
  id: string; members: string[]; agencies: AgencyId[]; roads: string[]; wards: string[]; segment_ids: string[];
  windows: [string, string][]; span_days: number; trench_m: number; dup_m: number; surface: "cc" | "asphalt";
  savings_inr: number; savings_low_inr: number; savings_high_inr: number; closure_days_saved: number;
  shop_days_saved: number; people_days_saved: number; redig_new_road: boolean; crosses_cutoff_now: number;
  p_open_cutoff_now: number;
  merged: { order: string[]; start: string; end: string; duration_d: number; p_open_cutoff: number; shared_trench: boolean; compat_blocks: string[] };
  stories: string[]; hex_shares: Record<string, number>;
  spare_ducts?: { ducts: number; future_digs: number; future_ids: string[]; savings_inr: number };
}

export interface Pair { a: string; b: string; gap_d: number; ov50: number; ov100: number; need: number; road_first: boolean }

export interface HexLayerEntry {
  score: number;
  metrics: {
    simulated: boolean; planned_digs: number; trench_m: number; overlapping_clusters: number;
    mergeable_savings_inr: number; closure_days_saved: number; shop_days: number; people_days: number;
    monsoon_open_m: number; redig_new_road_m: number; strike_risk_digs: number; overdue_digs: number;
    poor_air_days_30d: number; components: { waste: number; disruption: number; risk: number }; risk_raw: number;
  };
  reasons: string[];
}

export interface Road {
  sid: string; name: string | null; hw: string; ward: string; len_m: number; concreted_on: string | null;
  near: string[]; pipe_m: number; shops: number; residents: number; paths: LngLat[][];
}

export interface Ctx { kind: "metro" | "pipeline" | "school" | "health" | "bus_stop"; name: string | null; paths?: LngLat[][]; point?: LngLat }

export interface Summary {
  as_of: string; season_start: string; cutoff: string; freeze: string; days_to_cutoff: number; simulated: boolean;
  kpis: Record<string, number>;
  aqi: Record<string, { pm10_mean: number | null; pm10_max_day?: number; days_over_limit: number; days: number; live: boolean; source?: string }>;
  wards: Record<string, string>; agencies: Record<AgencyId, Agency>;
  compat: Record<string, string>;
  rates: { reinstate_inr_per_m: Record<string, number>; excavation_inr_per_m: number; merged_duration_factor: number; overrun_median: number; overrun_sigma: number; redig_months: number };
  stories: string[]; sources: Record<string, string>; bbox: [number, number, number, number]; population_source: string;
  ledger_by_cluster?: Record<string, { utility: string; agency: string; depth_m: number; year: number }[]>;
  contractors?: Record<string, { digs: number; late: number; late_share: number; avg_overrun_d: number }>;
  flood_spots?: { name: string; ward: string; lnglat: LngLat; precision: string; source: string }[];
  exam_window?: { start: string; end: string; source: string };
}

export interface Hex { h3_id: string; ward: string; label: string; population: number; ring: LngLat[] }

export interface World {
  summary: Summary; permits: Permit[]; current: Permit[]; byId: Map<string, Permit>;
  clusters: Cluster[]; pairs: Pair[]; layer: Record<string, HexLayerEntry>; hexes: Hex[];
  roads: Road[]; roadById: Map<string, Road>; ctx: Ctx[];
}

type Geo = { type: string; coordinates: unknown };
function toPaths(g: Geo): LngLat[][] {
  if (g.type === "LineString") return [g.coordinates as LngLat[]];
  if (g.type === "MultiLineString") return g.coordinates as LngLat[][];
  return [];
}

async function json<T>(path: string): Promise<T> {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`Couldn't load ${path} (${r.status}). Run the dig-once pipeline: python analyze.py`);
  return r.json() as Promise<T>;
}

export async function loadWorld(): Promise<World> {
  type FC<P> = { features: { properties: P; geometry: Geo }[] };
  const [summary, permitsFc, clusterFile, layer, areas, roadsFc, ctxFc] = await Promise.all([
    json<Summary>("digonce/summary.json"),
    json<FC<Omit<Permit, "paths">>>("digonce/permits.geojson"),
    json<{ clusters: Cluster[]; pairs: Pair[] }>("digonce/clusters.json"),
    json<Record<string, HexLayerEntry>>("layer_digonce.json"),
    json<FC<Hex>>("areas.geojson"),
    json<FC<Omit<Road, "paths">>>("digonce/roads.geojson"),
    json<FC<Omit<Ctx, "paths" | "point">>>("digonce/context.geojson"),
  ]);
  const permits: Permit[] = permitsFc.features.map((f) => ({ ...f.properties, paths: toPaths(f.geometry) }));
  const roads: Road[] = roadsFc.features.map((f) => ({ ...f.properties, paths: toPaths(f.geometry) }));
  const ctx: Ctx[] = ctxFc.features.map((f) =>
    f.geometry.type === "Point" ? { ...f.properties, point: f.geometry.coordinates as LngLat } : { ...f.properties, paths: toPaths(f.geometry) });
  return {
    summary, permits, current: permits.filter((p) => p.season === "current"),
    byId: new Map(permits.map((p) => [p.id, p])), clusters: clusterFile.clusters, pairs: clusterFile.pairs,
    layer, hexes: areas.features.map((f) => ({ ...f.properties, ring: (f.geometry.coordinates as LngLat[][])[0] })), roads, roadById: new Map(roads.map((r) => [r.sid, r])), ctx,
  };
}

// ---------------------------------------------------------------------------------------- format
export const DAY = 86_400_000;
export const d = (iso: string) => new Date(iso + "T00:00:00Z");
export const iso = (t: Date) => t.toISOString().slice(0, 10);
export const addDays = (isoDate: string, n: number) => iso(new Date(d(isoDate).getTime() + n * DAY));
export const daysBetween = (a: string, b: string) => Math.round((d(b).getTime() - d(a).getTime()) / DAY);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const fmtDate = (s: string) => { const t = d(s); return `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}`; };
export const fmtDateY = (s: string) => { const t = d(s); return `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]} ${t.getUTCFullYear()}`; };
export const fmtMonth = (s: string) => { const t = d(s); return `${MONTHS[t.getUTCMonth()]} ${t.getUTCFullYear()}`; };

/** Indian number grouping: 12,34,567 */
export const num = (n: number) => Math.round(n).toLocaleString("en-IN");
export function inr(n: number): string {
  if (Math.abs(n) >= 1e7) return `₹${(n / 1e7).toFixed(n >= 1e8 ? 1 : 2)} cr`;
  if (Math.abs(n) >= 1e5) return `₹${(n / 1e5).toFixed(1)} lakh`;
  return `₹${num(n)}`;
}
export const pct = (p: number) => `${Math.round(p * 100)}%`;

export const SHORT_AGENCY: Record<AgencyId, string> = {
  mgl: "MGL gas", aeml: "Adani power", telecom: "Telecom fibre", bmc_hyd: "BMC water",
  bmc_swd: "BMC sewer", mmrda: "Metro diversion", bmc_rd: "BMC road works",
};

export function hexToRgb(h: string, a = 255): [number, number, number, number] {
  const v = parseInt(h.replace("#", ""), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255, a];
}

/** Is the dig open (trench in the ground) on date t? Overdue digs stay open until fixed. */
export function openOn(p: Permit, t: string): boolean {
  if (p.start > t) return false;
  if (p.status === "overdue") return true;
  return t <= p.planned_end;
}
