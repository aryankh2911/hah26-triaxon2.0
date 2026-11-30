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
import { FindingBanner, HoverTooltip, LayerBadge, Legend, ResetButton } from './components/MapOverlays'
import { Inspector } from './components/Inspector'
import { WhatIfPanel, type WhatIfSettings } from './components/WhatIfPanel'
import { DemoCaptionBar, DemoOverlay } from './components/DemoOverlays'
import { useLiveDemo, type DemoUI, type Overlay, type Panel } from './demo/useLiveDemo'
import { areaName, siteShort } from './format'
import type { Map as MLMap } from 'maplibre-gl'
import { addDays, loadDigWorld } from './digonce/data'
import type { DigWorld, Permit, Road } from './digonce/data'
import { sameRoadStretch } from './digonce/logic'
import { DigMapLayers } from './digonce/DigMapLayers'
import type { DigHover } from './digonce/DigMapLayers'
import { DigLegend, DigTooltip } from './digonce/DigOverlays'
import { DigSummary } from './digonce/DigSummary'
import { CheckPanel, ClashesPanel, MonsoonPanel, PeoplePanel, Receipt } from './digonce/DigPanels'
import { SeasonTimeline } from './digonce/Timeline'
import { MonsoonOverlay } from './digonce/Rain'
import { MergeDesk } from './digonce/MergeDesk'
import { StreetLab } from './digonce/StreetLab'
import { AskPanel } from './digonce/AskPanel'
import CityIntro from './intro/CityIntro'
import type { CityHex, CitySite } from './intro/CityIntro'

type DigTab = 'clashes' | 'check' | 'people' | 'monsoon'
type Extra = null | 'ask' | DigTab
const DIG_TABS: [DigTab, string][] = [['clashes', 'Clashes'], ['check', 'Before you sign'], ['people', 'Who pays'], ['monsoon', 'Monsoon']]

export default function App() {
  const [data, setData] = useState<AppData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [dig, setDig] = useState<DigWorld | null>(null)
  const [digReady, setDigReady] = useState(false)
  const [intro, setIntro] = useState(() => !(location.hash === '#app' || sessionStorage.getItem('ib-intro-seen')))
  useEffect(() => {
    loadData().then(setData).catch((e) => setLoadError(String(e?.message ?? e)))
    loadDigWorld().then(setDig).catch((e) => console.warn('[dig once] detail files unavailable:', e)).finally(() => setDigReady(true))
  }, [])
  const intro3 = useMemo(() => {
    if (!data?.areas || !dig) return null
    const item = (h: string, k: 'fiscal' | 'transit') => dig.bill?.[h]?.items.find((i) => i.key === k)?.inr_per_year ?? 0
    const hexes: CityHex[] = data.areas.features.map((f) => {
      const h = f.properties.h3_id
      const tm = data.transit?.[h]?.metrics as Record<string, unknown> | undefined
      const sites = (tm?.sites ?? {}) as Record<string, { min_0030: number | null }>
      return {
        ward: f.properties.ward, served: tm?.stops_within_walk !== 0,
        measured: Boolean(dig.bill?.[h]),
        h3_id: h, ring: f.geometry.coordinates[0] as [number, number][],
        fiscal: item(h, 'fiscal'), transit: item(h, 'transit'),
        dig: Number((data.dig?.[h]?.metrics as Record<string, unknown> | undefined)?.mergeable_savings_inr ?? 0),
        sites: Object.entries(sites).map(([name, v]) => ({ name, min0030: v?.min_0030 ?? null })),
      }
    })
    const sites: CitySite[] = data.jobSites.map((j) => ({ name: j.name, lnglat: [j.lon, j.lat] }))
    const totals = { fiscal: hexes.reduce((a, h) => a + h.fiscal, 0), dig: dig.summary.kpis.savings_inr, transit: hexes.reduce((a, h) => a + h.transit, 0) }
    return { hexes, sites, totals }
  }, [data, dig])
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const [goDig, setGoDig] = useState(() => (location.hash === '#dig' ? 1 : 0))

  if (loadError) return <Splash error={loadError} />
  if (!data || !digReady) return <Splash />
  if (!data.areas) return <Splash error="areas.geojson is missing — run `npm run sync-data` from web/." />
  return (
    <>
      <Workspace data={data} dig={dig} goDig={goDig} onIntro={dig ? () => setIntro(true) : undefined} />
      {intro && dig && intro3 && (
        <CityIntro dig={dig} hexes={intro3.hexes} sites={intro3.sites} totals={intro3.totals} reduced={reduced}
          onEnter={() => { setIntro(false); sessionStorage.setItem('ib-intro-seen', '1') }}
          onEnterDig={() => { setIntro(false); sessionStorage.setItem('ib-intro-seen', '1'); history.replaceState(null, '', '#dig'); setGoDig((n) => n + 1) }} />
      )}
    </>
  )
}

function Workspace({ data, dig, goDig, onIntro }: { data: AppData; dig: DigWorld | null; goDig: number; onIntro?: () => void }) {
  const [ui, setUIState] = useState<DemoUI>({
    layer: 'combined',
    time: '0030',
    selected: null,
    panel: 'why',
    whatIf: { interventionId: 'night-bus', param: 30, scope: 'hex', preview: true },
  })
  const [camera, setCamera] = useState<CameraCommand>({ kind: 'fit', nonce: 0 })
  const [highlightWard, setHighlightWard] = useState<WardCode | null>(null)
  const [dimmed, setDimmed] = useState(false)
  const [emphasis, setEmphasis] = useState<string | null>(null)
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [hover, setHover] = useState<{ h3: string; x: number; y: number } | null>(null)
  const [basemapOnline, setBasemapOnline] = useState<boolean | null>(null)
  // ---- dig once ------------------------------------------------------------------------------
  const [map, setMap] = useState<MLMap | null>(null)
  const [extra, setExtra] = useState<Extra>(null)
  const [digDate, setDigDate] = useState(dig?.summary.as_of ?? '2026-11-30')
  const [merged, setMerged] = useState<Set<string>>(new Set())
  const [selCluster, setSelCluster] = useState<string | null>(null)
  const [selPermit, setSelPermit] = useState<string | null>(null)
  const [checkRoads, setCheckRoads] = useState<Road[]>([])
  const [overlayTool, setOverlayTool] = useState<null | 'desk' | 'lab'>(null)
  const [digHover, setDigHover] = useState<DigHover | null>(null)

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

  // "#dig" in the URL, or "See the digging" in the intro, opens the dig-once mode directly
  useEffect(() => { if (goDig) setUI({ layer: 'dig' }) }, [goDig, setUI])
  const digOn = ui.layer === 'dig' && Boolean(dig)
  useEffect(() => {
    if (digOn) setExtra((e) => (e === null || e === 'ask' ? 'clashes' : e))
    else setExtra((e) => (e === 'ask' ? e : null))
  }, [digOn])
  const toggleMerge = useCallback((id: string) => setMerged((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n }), [])
  const pickPermit = useCallback((pm: Permit) => {
    setSelPermit(pm.id)
    if (pm.cluster && extra !== 'people') { setSelCluster(pm.cluster); setExtra('clashes') }
    else { setSelCluster(null); setExtra('people') }
  }, [extra])
  const pickRoad = useCallback((r: Road) => { if (dig) setCheckRoads(sameRoadStretch(dig, r)) }, [dig])
  const heights = useMemo(() => {
    const out: Record<string, number> = {}
    if (!dig || !data.dig) return out
    const cut: Record<string, number> = {}
    for (const c of dig.clusters) if (merged.has(c.id)) for (const [h, f] of Object.entries(c.hex_shares)) cut[h] = (cut[h] ?? 0) + c.savings_inr * f
    const k = selCluster || selPermit ? 0.12 : 1
    for (const [h, r] of Object.entries(data.dig)) {
      const waste = Math.max(0, Number((r.metrics as Record<string, unknown>).mergeable_savings_inr ?? 0) - (cut[h] ?? 0))
      out[h] = Math.sqrt(waste) * 0.11 * k
    }
    return out
  }, [dig, data.dig, merged, selCluster, selPermit])
  const cluster = dig?.clusters.find((c) => c.id === selCluster) ?? null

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
        demoRunning={demo.running} onStartDemo={demo.start} onExitDemo={demo.exit} onIntro={onIntro}
      />
      <div className="flex min-h-0 flex-1">
        <Sidebar
          data={data} layer={ui.layer} time={ui.time} stats={stats} emphasis={emphasis}
          onLayer={(layer: LayerId) => setUI({ layer })}
          onTime={(time: TimeKey) => setUI({ time, layer: 'transit' })}
          slot={digOn && dig ? <DigSummary w={dig} merged={merged} onMergeAll={() => setMerged(new Set(dig.clusters.map((c) => c.id)))} onReset={() => setMerged(new Set())} /> : undefined}
        />

        <main className="relative min-w-0 flex-1 overflow-hidden bg-bg">
          <MapView
            data={data} colors={colors} selected={ui.selected} highlightWard={highlightWard}
            camera={camera} links={links} dimmed={dimmed}
            onHover={setHover} onSelect={onSelect} onBasemap={setBasemapOnline} onMap={setMap}
          />
          {dig && (
            <DigMapLayers
              map={map} w={dig} on={digOn} checking={digOn && extra === 'check'} date={digDate} merged={merged}
              selCluster={selCluster} selPermit={selPermit} checkRoads={checkRoads} heights={heights}
              onPickPermit={pickPermit} onPickRoad={pickRoad} onHover={setDigHover}
            />
          )}
          {digOn && <MonsoonOverlay on={digDate > dig!.summary.cutoff} />}
          {ui.layer === 'transit'
            ? <FindingBanner data={data} time={ui.time} stats={stats[ui.time]} emphasis={emphasis} />
            : <LayerBadge layer={ui.layer} data={data} />}
          {digOn ? <DigLegend checking={extra === 'check'} monsoon={digDate > dig!.summary.cutoff} /> : <Legend layer={ui.layer} time={ui.time} simulated={Boolean(overrides)} hexCount={layerHexCount} siteCount={stats['1100']?.sites ?? data.jobSites.length} />}
          <ResetButton onClick={() => { setHighlightWard(null); setSelCluster(null); setSelPermit(null); moveCamera('fit') }} />
          {!demo.running && !digOn && <HoverTooltip data={data} layer={ui.layer} time={ui.time} hover={hover} />}
          {digOn && dig && <DigTooltip w={dig} hover={digHover} />}
          {digOn && dig && <SeasonTimeline w={dig} date={digDate} setDate={setDigDate} merged={merged} />}
          <DemoCaptionBar caption={demo.caption} />
        </main>

        <aside className={`flex shrink-0 flex-col border-l border-line bg-panel min-h-0 transition-[width] duration-300 ${digOn ? 'w-[404px]' : 'w-[368px]'}`}>
          <div className="flex shrink-0 border-b border-line">
            {([['why', 'Why is this red?'], ['whatif', 'What if?']] as [Panel, string][]).map(([p, label]) => (
              <button
                key={p}
                onClick={() => { setExtra(null); setPanel(p) }}
                className={`relative flex-1 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                  extra === null && ui.panel === p ? 'text-ink' : 'text-ink-3 hover:text-ink-2'}`}
              >
                {label}
                <span className={`absolute inset-x-6 bottom-0 h-[2px] transition-opacity ${p === 'why' ? 'bg-transit' : 'bg-accent'}`} style={{ opacity: extra === null && ui.panel === p ? 1 : 0 }} />
              </button>
            ))}
            <button
              onClick={() => setExtra('ask')}
              className={`relative px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] transition-colors ${extra === 'ask' ? 'text-ink' : 'text-ink-3 hover:text-ink-2'}`}
            >
              Ask
              <span className="absolute inset-x-3 bottom-0 h-[2px] bg-kerb transition-opacity" style={{ opacity: extra === 'ask' ? 1 : 0 }} />
            </button>
          </div>
          {digOn && (
            <div className="flex shrink-0 border-b border-line bg-bg/40" role="tablist" aria-label="Dig once">
              {DIG_TABS.map(([t, label]) => (
                <button key={t} role="tab" aria-selected={extra === t} onClick={() => { setExtra(t); if (t !== 'clashes') setSelCluster(null) }}
                  className={`relative flex-1 py-2 text-[10.5px] font-semibold tracking-[0.06em] transition-colors ${extra === t ? 'text-ink' : 'text-ink-3 hover:text-ink-2'}`}>
                  {label}
                  <span className="absolute inset-x-3 bottom-0 h-[2px] bg-dig transition-opacity" style={{ opacity: extra === t ? 1 : 0 }} />
                </button>
              ))}
            </div>
          )}
          <div className={`scroll-thin min-h-0 flex-1 ${extra === 'ask' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
            {extra === 'ask' ? <AskPanel />
              : extra && dig ? (
                extra === 'clashes' ? (cluster
                  ? <Receipt w={dig} c={cluster} merged={merged.has(cluster.id)} onMerge={() => toggleMerge(cluster.id)} onBack={() => setSelCluster(null)} onDesk={() => setOverlayTool('desk')} onLab={() => setOverlayTool('lab')} />
                  : <ClashesPanel w={dig} merged={merged} onSelect={(id) => { setSelCluster(id); setSelPermit(null); const c = dig.clusters.find((x) => x.id === id); if (c && digDate < c.windows[0][0]) setDigDate(addDays(c.windows[0][0], 7)) }} />)
                : extra === 'check' ? <CheckPanel w={dig} roads={checkRoads} />
                : extra === 'people' ? <PeoplePanel w={dig} permit={selPermit ? dig.byId.get(selPermit) ?? null : null} onPick={(pm) => { setSelPermit(pm.id); setSelCluster(null) }} />
                : <MonsoonPanel w={dig} onPick={(pm) => { setSelPermit(pm.id); setSelCluster(null); setExtra('people') }} />
              ) : ui.panel === 'why' ? (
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
      {dig && cluster && overlayTool === 'desk' && <MergeDesk w={dig} c={cluster} merged={merged.has(cluster.id)} onApply={() => toggleMerge(cluster.id)} onClose={() => setOverlayTool(null)} />}
      {dig && cluster && overlayTool === 'lab' && <StreetLab w={dig} c={cluster} merged={merged.has(cluster.id)} onMerge={() => toggleMerge(cluster.id)} onClose={() => setOverlayTool(null)} />}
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
