// Shared types. Mirrors the team data contract in CLAUDE.md.
import type { BillFile } from './components/bill-receipt/types'
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon } from 'geojson'

export type LayerId = 'combined' | 'fiscal' | 'dig' | 'transit' | 'types'
export type TimeKey = '0500' | '1100' | '0030'
export const TIMES: TimeKey[] = ['0500', '1100', '0030']
export const TIME_LABEL: Record<TimeKey, string> = { '0500': '05:00', '1100': '11:00', '0030': '00:30' }

export type WardCode = 'K/E' | 'H/E' | 'L' | string

export interface AreaProps {
  h3_id: string
  ward: WardCode
  label?: string
  population?: number
}
export type AreaFeature = Feature<Polygon, AreaProps>
export type AreaCollection = FeatureCollection<Polygon, AreaProps>
export type WardCollection = FeatureCollection<Polygon | MultiPolygon, { ward: WardCode; label?: string }>

/** Generic per-hex layer record: `{ score, metrics, reasons }`. */
export interface LayerRecord<M = Record<string, unknown>> {
  score: number | null
  metrics: M
  reasons: string[]
}
export type LayerFile<M = Record<string, unknown>> = Record<string, LayerRecord<M>>

export interface SiteTimes {
  min_0500: number | null
  min_1100: number | null
  min_0030: number | null
  auto_fare_0030_inr?: number | null
}

export interface TransitMetrics {
  simulated?: boolean
  model?: string
  early_ratio?: number
  early_auto_only_sites?: number
  early_median_min?: number
  late_ratio?: number
  late_auto_only_sites?: number
  late_median_min?: number
  sites?: Record<string, SiteTimes>
  [k: string]: unknown
}

export interface CombinedRecord {
  total: number | null
  breakdown: { fiscal?: number | null; dig?: number | null; transit?: number | null }
  weights?: { fiscal?: number; dig?: number; transit?: number }
  stub_layers?: string[]
  reasons: string[]
}
export type CombinedFile = Record<string, CombinedRecord>

export interface JobSite {
  name: string
  category: string
  lat: number
  lon: number
  coordSource: string
}

export type DataKey = 'areas' | 'wards' | 'combined' | 'fiscal' | 'dig' | 'transit' | 'jobSites' | 'network' | 'typologies' | 'briefings'

export interface DataStatus {
  key: DataKey
  label: string
  file: string
  ok: boolean
  stub: boolean
  simulated: boolean
  /** nice to have: the app works fully without it */
  optional?: boolean
  error?: string
}

export interface AppData {
  areas: AreaCollection | null
  wards: WardCollection | null
  combined: CombinedFile | null
  fiscal: LayerFile | null
  dig: LayerFile | null
  transit: LayerFile<TransitMetrics> | null
  jobSites: JobSite[]
  /** optional map file from the transit pipeline: rail/metro lines, stations, bus segments */
  network: NetworkCollection | null
  /** optional: k-means neighbourhood types (pipelines/insights/typologies.py) */
  typologies: TypologyFile | null
  /** optional: AI ward briefings, numbers verified against facts (pipelines/insights/ward_briefings.py) */
  briefings: BriefingFile | null
  /** optional: Aryan's itemised ₹ per year per hexagon (pipelines/fiscal/bill.py) */
  bill: BillFile | null
  status: DataStatus[]
  /** h3_id → ward / label / population / centroid, built from areas.geojson */
  hexIndex: Record<string, HexInfo>
}

export interface HexInfo {
  h3_id: string
  ward: WardCode
  wardLabel: string
  population: number | null
  centroid: [number, number]
  nearest: { name: string; km: number } | null
  /** true when the hex comes from a layer file but is not yet in areas.geojson (geometry from its H3 id) */
  derived: boolean
}

export type NetworkKind = 'rail' | 'metro' | 'station' | 'bus'
export interface NetworkProps {
  kind: NetworkKind
  name?: string
  short?: string
  color?: string
  mode?: 'rail' | 'metro'
  dep_0500?: number
  dep_1100?: number
  dep_0030?: number
}
export type NetworkCollection = FeatureCollection<Geometry, NetworkProps>

export interface TypologyCluster {
  id: number
  name: string
  description: string
  hexes: number
  centre: Record<string, number>
  distinguishing: string[]
  money: { mean_fiscal_score: number | null; hexes_with_fiscal_data: number }
}
export interface TypologyFile {
  model: { method: string; features: string[]; k: number; silhouette: number; hexes_typed: number; generated: string; note?: string }
  clusters: TypologyCluster[]
  hexes: Record<string, { cluster: number; typicality: number }>
}
export interface BriefingFile {
  generated_by: string
  generated: string
  method: string
  wards: Record<string, { area: string; briefing: string[]; facts: Record<string, unknown> }>
}
