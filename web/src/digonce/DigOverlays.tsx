import { fmtDate, fmtDateY, num, SHORT_AGENCY } from './data'
import type { DigWorld } from './data'
import type { DigHover } from './DigMapLayers'
import { TENDER, TRENCH } from './DigMapLayers'

export function DigLegend({ checking, monsoon }: { checking: boolean; monsoon: boolean }) {
  const rows: [string, string][] = checking
    ? [[TRENCH.check, 'Your proposed dig'], ['#C9D6E8', 'Concreted in the last year'], ['#4A5A6E', 'Other roads: click one']]
    : [[TRENCH.clash, 'Dig that clashes with another'], [TRENCH.redig, 'Re-digs a new road, or overdue'], [TRENCH.solo, 'Dig with no clash'],
      [TRENCH.merged, 'Merged: one shared trench'], [TRENCH.flood, monsoon ? 'Open during the monsoon' : 'Open after 31 May (scrub to June)'], [TRENCH.future, 'Planned later']]
  return (
    <div className="anim-fade-up absolute left-4 top-16 z-10 w-[236px] rounded-[3px] border border-line bg-panel/92 px-3 py-2.5 backdrop-blur">
      <div className="eyebrow !text-[9px]">{checking ? 'Before you sign' : 'Trenches on the season date'}</div>
      <ul className="mt-2 flex flex-col gap-1">
        {rows.map(([c, l]) => <li key={l} className="flex items-center gap-2 text-[11px] text-ink-2"><span className="h-[5px] w-5 rounded-full" style={{ background: c }} />{l}</li>)}
        {!checking && <li className="flex items-center gap-2 text-[11px] text-ink-2"><span className="h-[5px] w-5" style={{ background: 'repeating-linear-gradient(90deg,#338CED 0 5px,transparent 5px 8px)' }} />Trunk water main (OSM)</li>}
        {!checking && <li className="flex items-center gap-2 text-[11px] text-ink-2"><span className="ml-1.5 mr-1.5 h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: TRENCH.flood }} />Known waterlogging spot</li>}
        {!checking && <li className="flex items-center gap-2 text-[11px] text-ink-2"><span className="h-[3px] w-5" style={{ background: `repeating-linear-gradient(90deg,${TENDER} 0 5px,transparent 5px 8px)` }} />Named in a BMC road tender <b className="ml-auto text-[8.5px] tracking-wider text-good">REAL</b></li>}
        {!checking && <li className="flex items-center gap-2 text-[11px] text-ink-2"><span className="h-2.5 w-5 rounded-[1px] bg-[#3A4556]" />New wards: no permit data, hover for records</li>}
      </ul>
      {!checking && <p className="mt-2 text-[9.5px] leading-snug text-ink-3">Column height: money re-spent on repeat digging in that hexagon.</p>}
    </div>
  )
}

type LayerRow = { score: number | null; reasons: string[] }
export function DigTooltip({ w, hover, layer }: { w: DigWorld; hover: DigHover | null; layer?: Record<string, LayerRow> | null }) {
  if (!hover) return null
  if (hover.kind === 'tender') {
    const t = w.tenders[Number(hover.id)]
    if (!t) return null
    return (
      <Box x={hover.x} y={hover.y}>
        <div className="flex items-center gap-2"><span className="text-[12px] font-semibold text-ink">{t.osm_name}</span><b className="ml-auto text-[8.5px] tracking-wider text-good">REAL RECORD</b></div>
        <div className="mt-0.5 text-[10.5px] leading-snug text-ink-2">Named in BMC tender {t.tender} ({fmtDateY(t.tender_date)}) for {t.side_strips ? 'concrete work on its side strips (edges only)' : 'cement-concrete rebuilding'}:</div>
        <div className="mt-0.5 text-[10.5px] italic leading-snug text-ink-3">“{t.road}”</div>
        <div className="mt-1 text-[10px] text-ink-3">Every utility that isn't laid before the concrete has to break it later.</div>
      </Box>
    )
  }
  if (hover.kind === 'hex') {
    const sg = w.signals?.[hover.id]
    const row = layer?.[hover.id]
    if (!sg && !row) return null
    const facts: string[] = []
    if (sg?.tender_road_m) facts.push(`${num(sg.tender_road_m)} m of road named in tender ${sg.tenders.join('/')}`)
    if (sg?.flood_spot) facts.push(`Reported waterlogging: ${sg.flood_spot}`)
    if (sg?.metro_works_m) facts.push(`${num(sg.metro_works_m)} m of Metro under construction`)
    if (sg?.trunk_pipeline_m) facts.push(`${num(sg.trunk_pipeline_m)} m of mapped trunk pipeline`)
    if (sg?.schools_on_main_roads) facts.push(`${sg.schools_on_main_roads} school${sg.schools_on_main_roads > 1 ? 's' : ''} on a main road`)
    return (
      <Box x={hover.x} y={hover.y}>
        <div className="flex items-baseline gap-2">
          <span className="text-[12px] font-semibold text-ink">Ward {sg?.ward}</span>
          <span className="ml-auto text-[10px] text-ink-3">{row?.score == null ? 'no score: permits not public' : `score ${row.score} · simulated permits`}</span>
        </div>
        {facts.length ? (
          <ul className="mt-1 flex flex-col gap-0.5 text-[10.5px] text-ink-2">{facts.map((f) => <li key={f}>· {f}</li>)}</ul>
        ) : <div className="mt-1 text-[10.5px] text-ink-3">{sg && !sg.osm_fetched ? 'Street records for this ward are still being fetched.' : 'Nothing on public record for this hexagon.'}</div>}
        {sg && sg.tender_roads_named_in_ward > 0 && <div className="mt-1 text-[10px] text-ink-3">{sg.tender_roads_named_in_ward} roads in this ward are named in BMC tenders · see On record</div>}
      </Box>
    )
  }
  if (hover.kind === 'road') {
    const r = w.roads.find((x) => x.sid === hover.id)
    if (!r) return null
    return (
      <Box x={hover.x} y={hover.y}>
        <div className="text-[12px] font-semibold text-ink">{r.name ?? 'Unnamed lane'}</div>
        <div className="text-[10.5px] text-ink-3">{r.concreted_on ? `Concreted ${fmtDate(r.concreted_on)}` : 'Click to check a new dig here'}{r.known_lines.length ? ` · ${r.known_lines.length} known line${r.known_lines.length > 1 ? 's' : ''} below` : ''}</div>
      </Box>
    )
  }
  const p = w.byId.get(hover.id)
  if (!p) return null
  return (
    <Box x={hover.x} y={hover.y}>
      <div className="text-[12px] font-semibold text-ink">{p.road}</div>
      <div className="text-[10.5px] text-ink-2">{SHORT_AGENCY[p.agency]} · {fmtDate(p.start)} – {fmtDate(p.planned_end)} · {num(p.length_m)} m</div>
      <div className="mt-1 flex flex-col gap-0.5 text-[10.5px]">
        {p.redig_new_road && <span className="text-transit">Road concreted {Math.round(p.months_since_concreted ?? 0)} months earlier</span>}
        {p.status === 'overdue' && <span className="text-transit">{p.overdue_days} days past its deadline</span>}
        {p.drain_risk && <span className="text-flood">Open in May near {p.drain_risk}</span>}
        {p.exam_clash && <span className="text-kerb">Beside schools in exam season</span>}
        {p.cluster && <span className="text-dig">Part of a clash · click for the bill</span>}
      </div>
    </Box>
  )
}
const Box = ({ x, y, children }: { x: number; y: number; children: React.ReactNode }) => (
  <div className="pointer-events-none absolute z-20 w-[240px] rounded-[3px] border border-line bg-panel/95 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)]" style={{ left: x + 14, top: y + 14 }}>{children}</div>
)
