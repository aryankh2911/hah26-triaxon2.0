// Layer definitions: which file each layer reads, how a hex is coloured, and the legend.
import type { AppData, LayerId, TimeKey } from '../types'
import { CATEGORY_META, accessFromSites, type AccessCategory } from '../transit/accessibility'
import type { SiteTimes } from '../types'

export interface LayerDef {
  id: LayerId
  name: string
  short: string
  tagline: string
  accent: string
  /** five colours, low → high hidden cost */
  ramp: string[]
}

export const LAYERS: LayerDef[] = [
  {
    id: 'combined', name: 'All hidden costs', short: 'Combined',
    tagline: 'Team Hidden Cost Score: money + disruption + time',
    accent: '#E6EDF6',
    ramp: ['#1C4456', '#2D7484', '#B79A4B', '#E47A43', '#EF5350'],
  },
  {
    id: 'fiscal', name: 'Money', short: 'Money',
    tagline: 'Areas that earn too little to pay for their roads',
    accent: '#F5B942',
    ramp: ['#2E2C26', '#5E5130', '#94763A', '#C99A3F', '#F5B942'],
  },
  {
    id: 'dig', name: 'Disruption', short: 'Disruption',
    tagline: 'Roadworks that clash and could be merged',
    accent: '#F08A45',
    ramp: ['#2F2A27', '#5F4231', '#985C3A', '#CC7440', '#F08A45'],
  },
  {
    id: 'transit', name: "People's time", short: 'Transit',
    tagline: 'Who is stranded at 5am or after midnight',
    accent: '#36C5F0',
    ramp: [],
  },
  {
    id: 'types', name: 'Neighbourhood types', short: 'Types',
    tagline: 'Machine learning groups places with the same problem',
    accent: '#B39BF5',
    ramp: [],
  },
]

/** Categorical colours for the k-means clusters (ids are ordered from least to most stranded at night). */
export const TYPE_COLORS = ['#2FB5A8', '#9B7BF2', '#E86FA8', '#D9A441', '#7FA7D9', '#C7C76A']
export const typeColor = (id: number) => TYPE_COLORS[id % TYPE_COLORS.length]

export const layerDef = (id: LayerId) => LAYERS.find((l) => l.id === id)!

export const NODATA_COLOR = CATEGORY_META.nodata.color
/** Money layer: hexes with no public roads (park, creek, mangrove, private campus), where tax per road can't exist */
export const NOROADS_COLOR = '#2B4A44'

export function rampColor(ramp: string[], score: number | null | undefined): string {
  if (score == null || !Number.isFinite(score)) return NODATA_COLOR
  const i = Math.min(ramp.length - 1, Math.max(0, Math.floor(score / (100 / ramp.length))))
  return ramp[i]
}

export interface HexStyle {
  color: string
  /** 0–100 for score layers; sites within 60 min for transit */
  value: number | null
  category?: AccessCategory
}

export function scoreFor(data: AppData, layer: LayerId, h3: string): number | null {
  switch (layer) {
    case 'combined': return data.combined?.[h3]?.total ?? null
    case 'fiscal': return data.fiscal?.[h3]?.score ?? null
    case 'dig': return data.dig?.[h3]?.score ?? null
    case 'transit': return data.transit?.[h3]?.score ?? null
    case 'types': return null
  }
}

export function hexStyle(
  data: AppData, layer: LayerId, time: TimeKey, h3: string,
  overrides?: Record<string, Record<string, SiteTimes>> | null,
): HexStyle {
  if (layer === 'transit') {
    const m = data.transit?.[h3]?.metrics
    const a = accessFromSites(overrides?.[h3] ?? m?.sites, time, m?.stops_within_walk)
    const category: AccessCategory = a ? a.category : 'nodata'
    return { color: CATEGORY_META[category].color, value: a ? a.within60 : null, category }
  }
  if (layer === 'types') {
    const t = data.typologies?.hexes[h3]
    return { color: t ? typeColor(t.cluster) : NODATA_COLOR, value: t ? t.cluster : null }
  }
  const s = scoreFor(data, layer, h3)
  if (layer === 'fiscal' && s == null && (data.fiscal?.[h3]?.metrics as Record<string, unknown> | undefined)?.no_roads) {
    return { color: NOROADS_COLOR, value: null }
  }
  return { color: rampColor(layerDef(layer).ramp, s), value: s }
}

export interface LegendItem { color: string; label: string; sub?: string }

export function legendFor(layer: LayerId, hexCount: number, siteCount = 20, data?: AppData): { title: string; items: LegendItem[]; note: string } {
  if (layer === 'types') {
    const t = data?.typologies
    return {
      title: 'Neighbourhood type',
      items: [
        ...(t?.clusters ?? []).map((c) => ({ color: typeColor(c.id), label: c.name, sub: `${c.hexes}` })),
        { color: NODATA_COLOR, label: 'Not typed', sub: 'no stop nearby' },
      ],
      note: t ? `k-means on ${t.model.features.length} transit features, k = ${t.model.k} (silhouette ${t.model.silhouette}).` : 'Typology file not available.',
    }
  }
  if (layer === 'transit') {
    return {
      title: 'Job sites reachable within 60 min',
      items: (['good', 'moderate', 'poor', 'severe', 'unserved', 'nodata'] as AccessCategory[]).map((c) => ({
        color: CATEGORY_META[c].color, label: CATEGORY_META[c].label, sub: CATEGORY_META[c].range,
      })),
      note: `Public transport only, door to door, out of ${siteCount} job sites.`,
    }
  }
  const def = layerDef(layer)
  const bands = ['0–20', '20–40', '40–60', '60–80', '80–100']
  return {
    title: layer === 'combined' ? 'Hidden Cost Score' : `${def.name} score`,
    items: [...def.ramp.map((c, i) => ({ color: c, label: bands[i] })).reverse(),
      ...(layer === 'fiscal' ? [{ color: NOROADS_COLOR, label: 'No BMC roads', sub: 'park, creek, mangrove or campus' }] : []),
      { color: NODATA_COLOR, label: 'No data' }],
    note: `Percentile across the ${hexCount} hexes. Higher = bigger hidden cost.`,
  }
}

/**
 * 0..1 extrusion height for the 3D view, straight from the data:
 * score layers use score / 100; People's time uses the share of job sites with no transit at the selected time.
 * Hexes without data, and "no stop nearby" hexes, stay flat.
 */
export function heightsFor(
  data: AppData, layer: LayerId, time: TimeKey,
  overrides?: Record<string, Record<string, SiteTimes>> | null,
): Record<string, number> {
  const out: Record<string, number> = {}
  for (const h3 of Object.keys(data.hexIndex)) {
    if (layer === 'transit') {
      const m = data.transit?.[h3]?.metrics
      const a = accessFromSites(overrides?.[h3] ?? m?.sites, time, m?.stops_within_walk)
      out[h3] = a && !a.unserved && a.total ? a.unreachable / a.total : 0
    } else if (layer === 'types') {
      // height = the cluster centre's night unreachable share, so each type reads as one plateau
      const t = data.typologies?.hexes[h3]
      const c = t ? data.typologies?.clusters.find((x) => x.id === t.cluster) : undefined
      out[h3] = c ? (c.centre.night_unreach_pct ?? 0) / 100 : 0
    } else {
      const s = scoreFor(data, layer, h3)
      out[h3] = s == null ? 0 : s / 100
    }
  }
  return out
}
