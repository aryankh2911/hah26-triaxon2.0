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
    accent: '#36C5F0',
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
    accent: '#EF5350',
    ramp: [],
  },
]

export const layerDef = (id: LayerId) => LAYERS.find((l) => l.id === id)!

export const NODATA_COLOR = CATEGORY_META.nodata.color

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
  const s = scoreFor(data, layer, h3)
  return { color: rampColor(layerDef(layer).ramp, s), value: s }
}

export interface LegendItem { color: string; label: string; sub?: string }

export function legendFor(layer: LayerId, hexCount: number, siteCount = 20): { title: string; items: LegendItem[]; note: string } {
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
    items: [...def.ramp.map((c, i) => ({ color: c, label: bands[i] })).reverse(), { color: NODATA_COLOR, label: 'No data' }],
    note: `Percentile across the ${hexCount} hexes. Higher = bigger hidden cost.`,
  }
}
