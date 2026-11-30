import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import type { AppData, LayerId, TimeKey, WardCode } from './types'
import { TIMES } from './types'
import { loadData } from './data/loadData'
import { haversineKm } from './data/geo'
import { hexStyle } from './layers/layers'
import { GOOD_TRIP_MIN, accessFromSites, networkStats, type NetworkStats } from './transit/accessibility'
import { interventionById } from './simulation/interventions'
import { runDemoSimulation } from './simulation/simulate'
import { MapView, type CameraCommand, type SiteLink } from './map/MapView'
import { TopBar, Logo } from './components/TopBar'
import { Sidebar } from './components/Sidebar'
import { FindingBanner, HoverTooltip, LayerBadge, Legend, NetworkToggle, ResetButton } from './components/MapOverlays'
import { Inspector } from './components/Inspector'
import { WhatIfPanel, type WhatIfSettings } from './components/WhatIfPanel'
import { DemoCaptionBar, DemoOverlay } from './components/DemoOverlays'
import { useLiveDemo, type DemoUI, type Overlay, type Panel } from './demo/useLiveDemo'
import { areaName, siteShort } from './format'

export default function App() {
  const [data, setData] = useState<AppData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  useEffect(() => {
    loadData().then(setData).catch((e) => setLoadError(String(e?.message ?? e)))
  }, [])

  if (loadError) return <Splash error={loadError} />
  if (!data) return <Splash />
  if (!data.areas) return <Splash error="areas.geojson is missing — run `npm run sync-data` from web/." />
  return <Workspace data={data} />
}

function Workspace({ data }: { data: AppData }) {
  const [ui, setUIState] = useState<DemoUI>({
    layer: 'combined',
    time: '0030',
    selected: null,
    panel: 'why',
    whatIf: { interventionId: 'night-bus', param: 30, scope: 'hex', preview: true },
    net: { rail: true, bus: false },
  })
  const [camera, setCamera] = useState<CameraCommand>({ kind: 'fit', nonce: 0 })
  const [highlightWard, setHighlightWard] = useState<WardCode | null>(null)
  const [dimmed, setDimmed] = useState(false)
  const [emphasis, setEmphasis] = useState<string | null>(null)
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [hover, setHover] = useState<{ h3: string; x: number; y: number } | null>(null)
  const [basemapOnline, setBasemapOnline] = useState<boolean | null>(null)

  /** Single entry point for UI changes; keeps the What-If map preview consistent. */
  const setUI = useCallback((patch: Partial<DemoUI>) => {
    setUIState((prev) => {
      const next = { ...prev, ...patch, whatIf: { ...prev.whatIf, ...(patch.whatIf ?? {}) } }
      if (next.panel === 'whatif' && next.whatIf.preview && (patch.whatIf || patch.panel)) {
        next.layer = 'transit'
        next.time = interventionById(next.whatIf.interventionId).time
      }
      return next
    })
  }, [])

  const moveCamera = useCallback((kind: CameraCommand['kind'], target?: string) =>
    setCamera((c) => ({ kind, target, nonce: c.nonce + 1 })), [])

  // ---- derived ------------------------------------------------------------
  const stats = useMemo(() => {
    const out = {} as Record<TimeKey, NetworkStats | null>
    TIMES.forEach((t) => { out[t] = networkStats(data.transit, t) })
    return out
  }, [data])

  const simulation = useMemo(() => {
    if (!data.transit || !ui.selected || !data.transit[ui.selected]) return null
    return runDemoSimulation({
      transit: data.transit,
      hexIndex: data.hexIndex,
      target: ui.selected,
      scope: ui.whatIf.scope,
      intervention: interventionById(ui.whatIf.interventionId),
      param: ui.whatIf.param,
    })
  }, [data, ui.selected, ui.whatIf])

  const overrides = ui.panel === 'whatif' && ui.whatIf.preview && simulation && ui.layer === 'transit' && ui.time === simulation.time
    ? simulation.overrides : null

  const colors = useMemo(() => {
    const out: Record<string, string> = {}
    Object.keys(data.hexIndex).forEach((h) => { out[h] = hexStyle(data, ui.layer, ui.time, h, overrides).color })
    return out
  }, [data, ui.layer, ui.time, overrides])

  const links = useMemo(() => {
    if (ui.layer !== 'transit' || !ui.selected) return null
    const info = data.hexIndex[ui.selected]
    const m = data.transit?.[ui.selected]?.metrics
    const a = accessFromSites(overrides?.[ui.selected] ?? m?.sites, ui.time, m?.stops_within_walk)
    if (!info || !a) return null
    const coords = Object.fromEntries(data.jobSites.map((s) => [s.name, s]))
    const sites: SiteLink[] = a.sites.filter((s) => coords[s.name]).map((s) => ({
      name: s.name, lon: coords[s.name].lon, lat: coords[s.name].lat,
      status: s.min == null ? 'none' : s.min <= GOOD_TRIP_MIN ? 'fast' : 'slow',
    }))
    return { from: info.centroid, sites }
  }, [data, ui.layer, ui.selected, ui.time, overrides])

  // ---- demo -----------------------------------------------------------------
  const wardCodes = useMemo(() => (data.wards?.features ?? []).map((f) => f.properties.ward), [data])
  const wardAreas = useMemo(() => (data.wards?.features ?? []).map((f) => areaName(f.properties.label ?? f.properties.ward)), [data])
  const facts = useMemo(() => {
    const w = stats['0030']?.worst
    const info = w ? data.hexIndex[w.h3] : undefined
    const near = info
      ? data.jobSites.map((s) => ({ n: siteShort(s.name), km: haversineKm(info.centroid, [s.lon, s.lat]) }))
          .filter((s) => s.km < 2.5).sort((a, b) => a.km - b.km).slice(0, 2).map((s) => s.n)
      : []
    return {
      worstHex: w?.h3 ?? null,
      worstWard: info?.ward ?? null,
      worstArea: info ? areaName(info.wardLabel) : null,
      worstNear: near.length ? near.join(' and ') : null,
      worstUnreachable: w?.access.unreachable ?? null,
      worstTotal: w?.access.total ?? null,
      unreachablePct0030: stats['0030']?.unreachablePct ?? null,
      middayMedian: stats['1100']?.medianOfMedians ?? null,
      digIsPlaceholder: Boolean(data.status.find((s) => s.key === 'dig')?.stub),
      hexCount: Object.keys(data.hexIndex).length,
      siteCount: stats['1100']?.sites ?? data.jobSites.length,
      areaList: wardAreas.join(', '),
      hasNetwork: Boolean(data.network),
    }
  }, [data, stats, wardAreas])

  const demo = useLiveDemo({
    getUI: () => ui,
    setUI,
    camera: moveCamera,
    highlightWard: setHighlightWard,
    dim: setDimmed,
    emphasis: setEmphasis,
    overlay: setOverlay,
  }, facts)

  const layerFile = ui.layer === 'combined' ? data.combined : data[ui.layer]
  const layerHexCount = Object.keys(layerFile ?? data.hexIndex).length

  const onSelect = useCallback((h3: string | null) => {
    if (demo.running) return
    setUI({ selected: h3 })
  }, [demo.running, setUI])

  const setPanel = (panel: Panel) => setUI({ panel })

  return (
    <div className="relative flex h-full min-w-[1180px] flex-col">
      <TopBar
        wards={wardCodes}
        layer={ui.layer} time={ui.time} status={data.status} basemapOnline={basemapOnline}
        demoRunning={demo.running} onStartDemo={demo.start} onExitDemo={demo.exit}
      />
      <div className="flex min-h-0 flex-1">
        <Sidebar
          data={data} layer={ui.layer} time={ui.time} stats={stats} emphasis={emphasis}
          onLayer={(layer: LayerId) => setUI({ layer })}
          onTime={(time: TimeKey) => setUI({ time, layer: 'transit' })}
        />

        <main className="relative min-w-0 flex-1 overflow-hidden bg-bg">
          <MapView
            data={data} colors={colors} selected={ui.selected} highlightWard={highlightWard}
            camera={camera} links={links} dimmed={dimmed} network={ui.net} time={ui.time}
            onHover={setHover} onSelect={onSelect} onBasemap={setBasemapOnline}
          />
          {ui.layer === 'transit'
            ? <FindingBanner data={data} time={ui.time} stats={stats[ui.time]} emphasis={emphasis} />
            : <LayerBadge layer={ui.layer} data={data} />}
          <Legend layer={ui.layer} time={ui.time} simulated={Boolean(overrides)} hexCount={layerHexCount} siteCount={stats['1100']?.sites ?? data.jobSites.length} network={data.network ? ui.net : null} />
          <ResetButton onClick={() => { setHighlightWard(null); moveCamera('fit') }} />
          <NetworkToggle available={Boolean(data.network)} value={ui.net} onChange={(net) => setUI({ net })} />
          {!demo.running && <HoverTooltip data={data} layer={ui.layer} time={ui.time} hover={hover} />}
          <DemoCaptionBar caption={demo.caption} />
        </main>

        <aside className="flex w-[368px] shrink-0 flex-col border-l border-line bg-panel min-h-0">
          <div className="flex shrink-0 border-b border-line">
            {([['why', 'Why is this red?'], ['whatif', 'What if?']] as [Panel, string][]).map(([p, label]) => (
              <button
                key={p}
                onClick={() => setPanel(p)}
                className={`relative flex-1 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                  ui.panel === p ? 'text-ink' : 'text-ink-3 hover:text-ink-2'}`}
              >
                {label}
                <span className={`absolute inset-x-6 bottom-0 h-[2px] transition-opacity ${p === 'why' ? 'bg-transit' : 'bg-accent'}`} style={{ opacity: ui.panel === p ? 1 : 0 }} />
              </button>
            ))}
          </div>
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
            {ui.panel === 'why' ? (
              <Inspector
                data={data} layer={ui.layer} time={ui.time} selected={ui.selected} emphasis={emphasis}
                onOpenWhatIf={() => setPanel('whatif')}
              />
            ) : (
              <WhatIfPanel
                data={data} selected={ui.selected} settings={ui.whatIf} result={simulation} emphasis={emphasis}
                onSelect={(h3) => setUI({ selected: h3 })}
                onSettings={(s: Partial<WhatIfSettings>) => setUI({ whatIf: s as WhatIfSettings })}
              />
            )}
          </div>
        </aside>
      </div>
      <DemoOverlay overlay={overlay} wards={wardAreas} />
    </div>
  )
}

function Splash({ error }: { error?: string }) {
  return (
    <div className="flex h-full items-center justify-center bg-bg">
      <div className="text-center anim-fade-in">
        <div className="flex justify-center"><Logo size={38} /></div>
        <div className="mt-4 text-[15px] font-semibold tracking-[0.2em] text-ink">THE INVISIBLE BILL</div>
        <div className="mt-1 text-[10px] tracking-[0.22em] text-ink-3">MUMBAI URBAN INTELLIGENCE</div>
        {error ? (
          <p className="mt-6 flex items-center justify-center gap-2 text-[12px] text-warn"><AlertTriangle size={14} /> {error}</p>
        ) : (
          <div className="mx-auto mt-6 h-[2px] w-40 overflow-hidden bg-line">
            <div className="h-full w-1/3 bg-accent" style={{ animation: 'progress 1.2s ease-in-out infinite' }} />
          </div>
        )}
      </div>
    </div>
  )
}
