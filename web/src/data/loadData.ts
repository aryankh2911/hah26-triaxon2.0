// Loads the team's contract files. Every file is optional: a missing or broken file
// is reported in `status` and the app keeps working with whatever is available.
import type {
  AppData, AreaCollection, CombinedFile, DataKey, DataStatus, HexInfo, JobSite,
  BriefingFile, LayerFile, NetworkCollection, TransitMetrics, TypologyFile, WardCollection,
} from '../types'
import { parseJobSites } from './jobSites'
import { haversineKm, pointInGeometry, polygonCentroid } from './geo'
import { cellToBoundary } from 'h3-js'
import type { AreaFeature } from '../types'

const BASE = `${import.meta.env.BASE_URL}data/`

const FILES: { key: DataKey; label: string; file: string; optional?: boolean }[] = [
  { key: 'areas', label: 'Hexagon grid', file: 'areas.geojson' },
  { key: 'wards', label: 'Ward boundaries', file: 'demo_wards.geojson' },
  { key: 'combined', label: 'Hidden Cost Score', file: 'hidden_cost_score.json' },
  { key: 'fiscal', label: 'Money (fiscal)', file: 'layer_fiscal.json' },
  { key: 'dig', label: 'Disruption (dig once)', file: 'layer_digonce.json' },
  { key: 'transit', label: "People's time (transit)", file: 'layer_transit.json' },
  { key: 'jobSites', label: 'Job sites', file: 'job_sites.csv' },
  { key: 'network', label: 'Rail, metro & bus map', file: 'transit_network.geojson', optional: true },
  { key: 'typologies', label: 'Neighbourhood types (ML)', file: 'typologies.json', optional: true },
  { key: 'briefings', label: 'AI ward briefings', file: 'ward_briefings.json', optional: true },
]

async function fetchFile(file: string): Promise<string> {
  const res = await fetch(BASE + file, { cache: 'no-cache' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const text = await res.text()
  // Vite's dev server answers unknown paths with index.html
  if (text.trimStart().startsWith('<')) throw new Error('not found')
  return text
}

function anyMetricFlag(file: LayerFile | null, flag: 'stub' | 'simulated'): boolean {
  if (!file) return false
  return Object.values(file).some((r) => Boolean(r?.metrics && (r.metrics as Record<string, unknown>)[flag]))
}

export async function loadData(): Promise<AppData> {
  const results = await Promise.allSettled(FILES.map((f) => fetchFile(f.file)))
  const raw: Partial<Record<DataKey, string>> = {}
  const errors: Partial<Record<DataKey, string>> = {}
  results.forEach((r, i) => {
    const k = FILES[i].key
    if (r.status === 'fulfilled') raw[k] = r.value
    else errors[k] = String((r.reason as Error)?.message ?? r.reason)
  })

  const parse = <T,>(k: DataKey): T | null => {
    if (raw[k] == null) return null
    try {
      return JSON.parse(raw[k]!) as T
    } catch (e) {
      errors[k] = 'invalid JSON'
      return null
    }
  }

  const areas = parse<AreaCollection>('areas')
  const wards = parse<WardCollection>('wards')
  const combined = parse<CombinedFile>('combined')
  const fiscal = parse<LayerFile>('fiscal')
  const dig = parse<LayerFile>('dig')
  const transit = parse<LayerFile<TransitMetrics>>('transit')
  const network = parse<NetworkCollection>('network')
  const typologies = parse<TypologyFile>('typologies')
  const briefings = parse<BriefingFile>('briefings')
  let jobSites: JobSite[] = []
  if (raw.jobSites) {
    try {
      jobSites = parseJobSites(raw.jobSites)
    } catch {
      errors.jobSites = 'invalid CSV'
    }
  }

  const combinedStub = combined ? Object.values(combined).some((r) => (r.stub_layers ?? []).length > 0) : false
  const loaded: Record<DataKey, unknown> = { areas, wards, combined, fiscal, dig, transit, jobSites: jobSites.length ? jobSites : null, network, typologies, briefings }
  const status: DataStatus[] = FILES.map((f) => {
    const file = loaded[f.key] as LayerFile | null
    const isLayer = f.key === 'fiscal' || f.key === 'dig' || f.key === 'transit'
    return {
      key: f.key,
      label: f.label,
      file: f.file,
      ok: loaded[f.key] != null,
      stub: (isLayer && anyMetricFlag(file, 'stub')) || (f.key === 'combined' && combinedStub),
      simulated: isLayer && anyMetricFlag(file, 'simulated'),
      optional: f.optional,
      error: errors[f.key],
    }
  })

  const hexIndex: Record<string, HexInfo> = {}
  const wardLabels: Record<string, string> = {}
  wards?.features.forEach((w) => { if (w.properties?.label) wardLabels[w.properties.ward] = w.properties.label })

  // Hexes that a layer already covers but areas.geojson doesn't yet (e.g. a newly added ward whose
  // population/fiscal run is pending). Geometry comes from the H3 id itself, the ward from the ward
  // polygons, so nothing is invented; these hexes show "no data" on layers that don't cover them.
  const derivedIds = new Set<string>()
  if (areas) {
    const known = new Set(areas.features.map((f) => f.properties.h3_id))
    for (const file of [transit, combined, fiscal, dig] as (Record<string, unknown> | null)[]) {
      Object.keys(file ?? {}).forEach((h) => { if (!known.has(h)) derivedIds.add(h) })
    }
    for (const h of derivedIds) {
      let ring: [number, number][]
      try {
        ring = cellToBoundary(h, true) as [number, number][]
      } catch {
        continue // not a valid H3 id
      }
      const c = polygonCentroid(ring)
      const w = wards?.features.find((wf) => pointInGeometry(c, wf.geometry))
      if (!w) continue // outside the study wards: don't draw it
      const f: AreaFeature = {
        type: 'Feature',
        properties: { h3_id: h, ward: w.properties.ward, label: w.properties.label },
        geometry: { type: 'Polygon', coordinates: [ring] },
      }
      areas.features.push(f)
    }
  }

  areas?.features.forEach((f) => {
    const p = f.properties
    const centroid = polygonCentroid(f.geometry.coordinates[0] as [number, number][])
    let nearest: HexInfo['nearest'] = null
    for (const s of jobSites) {
      const km = haversineKm(centroid, [s.lon, s.lat])
      if (!nearest || km < nearest.km) nearest = { name: s.name, km }
    }
    hexIndex[p.h3_id] = {
      h3_id: p.h3_id,
      ward: p.ward,
      wardLabel: p.label ?? wardLabels[p.ward] ?? p.ward,
      population: typeof p.population === 'number' ? p.population : null,
      centroid,
      nearest,
      derived: derivedIds.has(p.h3_id),
    }
  })

  const bill = await fetchFile('invisible_bill.json').then((t) => JSON.parse(t)).catch(() => null)
  return { areas, wards, combined, fiscal, dig, transit, jobSites, network, typologies, briefings, bill, status, hexIndex }
}
