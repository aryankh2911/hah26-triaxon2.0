import type { StyleSpecification } from 'maplibre-gl'

const CARTO_DARK = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'

export const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#080B12' } }],
}

/** CARTO Dark Matter, tinted to the app palette. Falls back to a plain canvas when offline. */
export async function loadBaseStyle(): Promise<{ style: StyleSpecification; online: boolean }> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 5000)
  try {
    const res = await fetch(CARTO_DARK, { signal: ctrl.signal })
    if (!res.ok) throw new Error(String(res.status))
    const style = (await res.json()) as StyleSpecification
    for (const layer of style.layers) {
      const paint = (layer as { paint?: Record<string, unknown> }).paint ?? {}
      if (layer.type === 'background') paint['background-color'] = '#080B12'
      else if (layer.id.includes('water') && layer.type === 'fill') paint['fill-color'] = '#0A1320'
      else if (layer.type === 'symbol') paint['text-opacity'] = 0.55
      ;(layer as { paint?: Record<string, unknown> }).paint = paint
    }
    return { style, online: true }
  } catch {
    return { style: FALLBACK_STYLE, online: false }
  } finally {
    clearTimeout(timer)
  }
}
