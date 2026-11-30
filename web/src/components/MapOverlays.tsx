import { Bus, FlaskConical, Maximize2, TrainFront } from 'lucide-react'
import type { AppData, LayerId, TimeKey } from '../types'
import { TIME_LABEL } from '../types'
import { layerDef, legendFor, scoreFor, typeColor } from '../layers/layers'
import { CATEGORY_META, hexAccess, nearLabel, type NetworkStats } from '../transit/accessibility'
import { areaName, pct, siteShort } from '../format'

export function Legend({ layer, time, simulated, hexCount, siteCount, network, data }: { layer: LayerId; time: TimeKey; simulated: boolean; hexCount: number; siteCount: number; network: { rail: boolean; bus: boolean } | null; data: AppData }) {
  const lg = legendFor(layer, hexCount, siteCount, data)
  return (
    <div key={layer} className="anim-fade-up absolute left-4 bottom-4 z-10 w-[218px] rounded-[3px] border border-line bg-panel/92 backdrop-blur px-3 py-2.5">
      <div className="flex items-baseline justify-between">
        <span className="eyebrow !text-[9px]">{lg.title}</span>
        {layer === 'transit' && <span className="font-mono text-[10px] text-ink-2">{TIME_LABEL[time]}</span>}
      </div>
      <ul className="mt-2 flex flex-col gap-1">
        {lg.items.map((it) => (
          <li key={it.label} className="flex items-center gap-2 text-[11px]">
            <span className="h-2.5 w-4 rounded-[1px]" style={{ background: it.color }} />
            <span className="text-ink-2">{it.label}</span>
            {it.sub && <span className="ml-auto text-[9.5px] text-ink-3">{it.sub}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[9.5px] leading-snug text-ink-3">{lg.note}</p>
      {network && (network.rail || network.bus) && (
        <div className="mt-2.5 border-t border-line-soft pt-2">
          <div className="flex items-baseline justify-between">
            <span className="eyebrow !text-[9px]">Network</span>
            <span className="font-mono text-[10px] text-ink-2">{TIME_LABEL[time]} ± 30 min</span>
          </div>
          <ul className="mt-1.5 flex flex-col gap-1 text-[10.5px] text-ink-2">
            {network.rail && (
              <>
                <li className="flex items-center gap-2"><span className="flex gap-0.5"><i className="h-[3px] w-2 bg-[#EF4A27]" /><i className="h-[3px] w-2 bg-[#34B556]" /><i className="h-[3px] w-2 bg-[#00AEEF]" /></span>Rail &amp; metro, official colours</li>
                <li className="flex items-center gap-2"><span className="flex w-[26px] gap-1"><i className="h-2 w-2 rounded-full border border-bg bg-white" /><i className="h-2 w-2 rounded-full border border-[#8592A6] bg-bg" /></span>Station: trains / none</li>
              </>
            )}
            {network.bus && (
              <li className="flex items-center gap-2"><span className="flex w-[26px] flex-col gap-[2px]"><i className="h-[3px] w-full bg-[#D5DEEA]" /><i className="h-px w-full bg-[#4A5568]" /></span>Bus: thicker = more buses/hr</li>
            )}
          </ul>
        </div>
      )}
      {simulated && (
        <p className="mt-1.5 flex items-center gap-1 text-[9.5px] font-semibold tracking-wider text-accent">
          <FlaskConical size={10} /> SHOWING WHAT-IF SIMULATION
        </p>
      )}
    </div>
  )
}

export function ResetButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      title="Reset map view"
      className="absolute right-4 top-4 z-10 flex items-center gap-1.5 rounded-[3px] border border-line bg-panel/92 backdrop-blur px-2.5 py-1.5 text-[10.5px] font-semibold tracking-[0.1em] text-ink-2 hover:text-ink hover:border-ink-3 transition-colors"
    >
      <Maximize2 size={11} /> RESET VIEW
    </button>
  )
}

export function HoverTooltip({ data, layer, time, hover }: { data: AppData; layer: LayerId; time: TimeKey; hover: { h3: string; x: number; y: number } | null }) {
  if (!hover) return null
  const info = data.hexIndex[hover.h3]
  if (!info) return null
  const near = nearLabel(info)
  const def = layerDef(layer)
  let main: React.ReactNode
  if (layer === 'transit') {
    const a = hexAccess(data.transit, hover.h3, time)
    main = a ? (
      <>
        <Row k="Within 60 min" v={`${a.within60} / ${a.total}`} color={CATEGORY_META[a.category].color} />
        <Row k="No transit in 3 h" v={`${a.unreachable}`} color={a.unreachable ? '#EF5350' : undefined} />
        <Row k="Median trip" v={a.medianMin != null ? `${Math.round(a.medianMin)} min` : '—'} />
      </>
    ) : <Row k="Transit" v="no data" />
  } else if (layer === 'types') {
    const t = data.typologies?.hexes[hover.h3]
    const c = t ? data.typologies?.clusters.find((x) => x.id === t.cluster) : undefined
    main = c ? <Row k="Type" v={c.name} color={typeColor(c.id)} /> : <Row k="Type" v="not typed" />
  } else {
    const s = scoreFor(data, layer, hover.h3)
    main = <Row k={layer === 'combined' ? 'Hidden Cost Score' : `${def.name} score`} v={s != null ? String(Math.round(s)) : 'no data'} color={def.accent} />
  }
  return (
    <div
      className="pointer-events-none absolute z-20 w-[210px] rounded-[3px] border border-line bg-panel/95 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
      style={{ left: hover.x + 14, top: hover.y + 14 }}
    >
      <div className="text-[12px] font-semibold text-ink">{areaName(info.wardLabel)}</div>
      <div className="text-[10px] text-ink-3">{info.ward}{near ? ` · ${near}` : ''}</div>
      <div className="mt-1.5 flex flex-col gap-0.5">{main}</div>
      <div className="mt-1.5 text-[9.5px] text-ink-3">Click to inspect</div>
    </div>
  )
}

const Row = ({ k, v, color }: { k: string; v: string; color?: string }) => (
  <div className="flex justify-between text-[11px]">
    <span className="text-ink-3">{k}</span>
    <span className="font-mono num" style={{ color: color ?? '#E6EDF6' }}>{v}</span>
  </div>
)

/** Key finding for the selected departure time, computed from the data (never hard-coded). */
export function FindingBanner({ data, time, stats, emphasis }: { data: AppData; time: TimeKey; stats: NetworkStats | null; emphasis: string | null }) {
  if (!stats) return null
  const worst = stats.worst
  const info = worst ? data.hexIndex[worst.h3] : undefined
  let headline: React.ReactNode, sub: React.ReactNode, tone: 'bad' | 'warn' | 'ok'
  // a handful of unreachable trips (< 1%) doesn't change the story of that hour: keep the "slower" framing
  const fewStranded = stats.unreachableTrips > 0 && stats.unreachablePct < 1
  if (stats.unreachableTrips > 0 && !fewStranded) {
    tone = 'bad'
    headline = <><span className="num">{pct(stats.unreachablePct)}</span> of trips unreachable within 3 hours</>
    sub = worst && info ? (
      <span className={`inline-flex items-center gap-2 rounded-[2px] px-1.5 -mx-1.5 py-0.5 ${emphasis === 'worst' ? 'emph' : ''}`}>
        <span className="font-semibold text-ink uppercase tracking-[0.08em]">{areaName(info.wardLabel)}</span>
        <span className="font-mono num text-transit font-semibold">{worst.access.unreachable} / {worst.access.total}</span>
        <span className="text-ink-2">job sites unreachable{info.nearest && info.nearest.km < 2.5 ? ` · around ${siteShort(info.nearest.name)}` : ''}</span>
      </span>
    ) : null
  } else if (stats.medianOfMedians != null && stats.middayMedianOfMedians != null && time !== '1100') {
    tone = 'warn'
    const ratio = stats.medianOfMedians / stats.middayMedianOfMedians
    headline = <>{fewStranded ? 'Almost every' : 'Every'} job site reachable — but trips take <span className="num">{ratio.toFixed(1)}×</span> longer than midday</>
    sub = (
      <span className="text-ink-2 num">
        Median trip {Math.round(stats.medianOfMedians)} min vs {Math.round(stats.middayMedianOfMedians)} min at 11:00
        {fewStranded
          ? ` · only ${stats.unreachableTrips} of ${stats.trips.toLocaleString('en-IN')} trips can't be made within 3 h`
          : ' · slower, not impossible'}
      </span>
    )
  } else {
    tone = 'ok'
    headline = <>Midday baseline: all <span className="num">{stats.trips.toLocaleString('en-IN')}</span> trips possible</>
    sub = <span className="text-ink-2 num">Median trip {stats.medianOfMedians != null ? Math.round(stats.medianOfMedians) : '—'} min · {stats.hexes} hexes × {stats.sites} job sites</span>
  }
  const color = tone === 'bad' ? '#EF5350' : tone === 'warn' ? '#E8C547' : '#43C98B'
  return (
    <div key={time} className="anim-fade-up absolute left-1/2 top-4 z-10 -translate-x-1/2 w-max max-w-[min(680px,calc(100%-260px))]">
      <div className={`rounded-[3px] border bg-panel/94 backdrop-blur px-4 py-2.5 ${emphasis === 'unreachable' ? 'emph' : ''}`} style={{ borderColor: `${color}66` }}>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] rounded-[2px] px-1.5 py-0.5 text-bg font-semibold" style={{ background: color }}>{TIME_LABEL[time]}</span>
          <span className="rounded-[2px] border border-line px-1 py-px text-[8.5px] font-semibold tracking-[0.14em] text-ink-3" title="Community timetables and a draft model: validate before quoting">PRELIMINARY</span>
          <span className="text-[13.5px] font-semibold uppercase tracking-[0.06em] text-ink">{headline}</span>
        </div>
        {sub && <div className="mt-1 text-[11.5px]">{sub}</div>}
      </div>
    </div>
  )
}

export function LayerBadge({ layer, data }: { layer: LayerId; data: AppData }) {
  const st = data.status.find((s) => s.key === (layer === 'combined' ? 'combined' : layer === 'types' ? 'typologies' : layer))
  if (!st) return null
  if (layer === 'types') {
    return st.ok
      ? <Badge tone="info">Machine learning · k-means on transit profiles · {data.typologies?.model.hexes_typed} hexagons</Badge>
      : <Badge tone="muted">Neighbourhood types not computed yet (pipelines/insights)</Badge>
  }
  if (!st.ok) return <Badge tone="muted">{layerDef(layer).name} data not delivered yet</Badge>
  if (layer === 'dig' && st.stub) return <Badge tone="warn">Placeholder data — dig-once layer (Ayush) not delivered yet</Badge>
  if (layer === 'dig' && st.simulated) return <Badge tone="muted">Simulated permits on real OpenStreetMap roads</Badge>
  if (layer === 'combined' && st.stub) return <Badge tone="warn">Includes placeholder dig-once scores</Badge>
  return null
}

function Badge({ tone, children }: { tone: 'warn' | 'muted' | 'info'; children: React.ReactNode }) {
  return (
    <div className="anim-fade-up absolute left-1/2 top-4 z-10 -translate-x-1/2 w-max max-w-[calc(100%-260px)]">
      <div className={`flex items-center gap-1.5 rounded-[3px] border px-3 py-1.5 text-[11px] font-semibold tracking-[0.06em] ${
        tone === 'warn' ? 'border-warn/40 bg-warn/10 text-warn' : tone === 'info' ? 'border-[#B39BF5]/40 bg-[#B39BF5]/10 text-[#C9B8FA]' : 'border-line bg-panel text-ink-3'}`}>
        <FlaskConical size={12} /> {children}
      </div>
    </div>
  )
}

export function NetworkToggle({ available, value, onChange }: {
  available: boolean
  value: { rail: boolean; bus: boolean }
  onChange: (v: { rail: boolean; bus: boolean }) => void
}) {
  const btn = (on: boolean) =>
    `flex items-center gap-1.5 px-2.5 py-1.5 text-[10.5px] font-semibold tracking-[0.08em] transition-colors disabled:opacity-40 ${
      on ? 'bg-panel-2 text-ink' : 'text-ink-3 hover:text-ink-2'}`
  return (
    <div
      className="absolute right-4 top-14 z-10 flex overflow-hidden rounded-[3px] border border-line bg-panel/92 backdrop-blur divide-x divide-line"
      title={available ? 'Show the transit network' : 'Network map file not available (run export_network_map.py)'}
    >
      <button disabled={!available} aria-pressed={value.rail} onClick={() => onChange({ ...value, rail: !value.rail })} className={btn(value.rail && available)}>
        <TrainFront size={11} /> RAIL &amp; METRO
      </button>
      <button disabled={!available} aria-pressed={value.bus} onClick={() => onChange({ ...value, bus: !value.bus })} className={btn(value.bus && available)}>
        <Bus size={11} /> BUSES
      </button>
    </div>
  )
}

export function ViewToggle({ view3d, onChange }: { view3d: boolean; onChange: (v: boolean) => void }) {
  const btn = (on: boolean) =>
    `px-2.5 py-1.5 text-[10.5px] font-semibold tracking-[0.08em] transition-colors ${on ? 'bg-panel-2 text-ink' : 'text-ink-3 hover:text-ink-2'}`
  return (
    <div className="absolute right-4 top-[92px] z-10 flex flex-col items-end gap-1">
      <div className="flex overflow-hidden rounded-[3px] border border-line bg-panel/92 backdrop-blur divide-x divide-line">
        <button aria-pressed={!view3d} onClick={() => onChange(false)} className={btn(!view3d)}>2D</button>
        <button aria-pressed={view3d} onClick={() => onChange(true)} className={btn(view3d)} title="Raise each hexagon by the active layer's value">3D</button>
      </div>
      {view3d && <span className="rounded-[2px] bg-panel/90 px-1.5 py-0.5 text-[9.5px] text-ink-3">Height = layer value, exaggerated</span>}
    </div>
  )
}
