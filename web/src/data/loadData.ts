// Loads the team's contract files. Every file is optional: a missing or broken file
// is reported in `status` and the app keeps working with whatever is available.
import type {
  AppData, AreaCollection, CombinedFile, DataKey, DataStatus, HexInfo, JobSite,
  LayerFile, TransitMetrics, WardCollection,
} from '../types'
import { parseJobSites } from './jobSites'
import { haversineKm, polygonCentroid } from './geo'

const BASE = `${import.meta.env.BASE_URL}data/`

const FILES: { key: DataKey; label: string; file: string }[] = [
  { key: 'areas', label: 'Hexagon grid', file: 'areas.geojson' },
  { key: 'wards', label: 'Ward boundaries', file: 'demo_wards.geojson' },
  { key: 'combined', label: 'Hidden Cost Score', file: 'hidden_cost_score.json' },
  { key: 'fiscal', label: 'Money (fiscal)', file: 'layer_fiscal.json' },
  { key: 'dig', label: 'Disruption (dig once)', file: 'layer_digonce.json' },
  { key: 'transit', label: "People's time (transit)", file: 'layer_transit.json' },
  { key: 'jobSites', label: 'Job sites', file: 'job_sites.csv' },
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
  let jobSites: JobSite[] = []
  if (raw.jobSites) {
    try {
      jobSites = parseJobSites(raw.jobSites)
    } catch {
      errors.jobSites = 'invalid CSV'
    }
  }

  const combinedStub = combined ? Object.values(combined).some((r) => (r.stub_layers ?? []).length > 0) : false
  const loaded: Record<DataKey, unknown> = { areas, wards, combined, fiscal, dig, transit, jobSites: jobSites.length ? jobSites : null }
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
      error: errors[f.key],
    }
  })

  const hexIndex: Record<string, HexInfo> = {}
  const wardLabels: Record<string, string> = {}
  wards?.features.forEach((w) => { if (w.properties?.label) wardLabels[w.properties.ward] = w.properties.label })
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
    }
  })

  return { areas, wards, combined, fiscal, dig, transit, jobSites, status, hexIndex }
}
