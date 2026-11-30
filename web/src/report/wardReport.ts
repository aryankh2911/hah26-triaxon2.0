// One-page ward report for officials: a self-contained HTML page they can print or save as PDF.
// Every figure is computed here from the loaded data files; hypothetical and placeholder items are labelled.
import type { AppData } from '../types'
import { accessFromSites } from '../transit/accessibility'
import { interventionById } from '../simulation/interventions'
import { wardFixList } from '../simulation/fixList'
import { areaName } from '../format'

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const crore = (n: number) => `₹${(n / 1e7).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} cr`

export function buildWardReport(data: AppData, ward: string): string {
  const hexes = Object.values(data.hexIndex).filter((h) => h.ward === ward)
  const label = hexes[0]?.wardLabel ?? ward
  const name = areaName(label)

  // people's time at 00:30 and 05:00
  let served = 0, noStop = 0, trips = 0, night = 0, early = 0, stranded = 0
  for (const h of hexes) {
    const m = data.transit?.[h.h3_id]?.metrics
    const a = accessFromSites(m?.sites, '0030', m?.stops_within_walk)
    if (!a) continue
    if (a.unserved) { noStop++; continue }
    served++; trips += a.total; night += a.unreachable
    if (a.unreachable === a.total) stranded++
    early += accessFromSites(m?.sites, '0500', m?.stops_within_walk)?.unreachable ?? 0
  }
  const nightPct = trips ? Math.round((100 * night) / trips) : null

  // neighbourhood types
  const typeCounts = new Map<string, number>()
  for (const h of hexes) {
    const t = data.typologies?.hexes[h.h3_id]
    const c = t ? data.typologies?.clusters.find((x) => x.id === t.cluster) : undefined
    if (c) typeCounts.set(c.name, (typeCounts.get(c.name) ?? 0) + 1)
  }

  // money: Aryan's bill, summed over the ward's hexagons that have one
  const bills = hexes.map((h) => data.bill?.[h.h3_id]).filter(Boolean) as NonNullable<AppData['bill']>[string][]
  // Sum the line items that exist. A hexagon whose bill is incomplete (a layer hasn't covered it yet) adds its
  // known items, never a 0 total; the report then says the figure is "so far" and how many items are missing.
  const itemTotals = new Map<string, { label: string; v: number; simulated: boolean; missing: number }>()
  for (const b of bills) for (const it of b.items) {
    const cur = itemTotals.get(it.key) ?? { label: it.label.replace(/^\S+\s/, ''), v: 0, simulated: false, missing: 0 }
    if (it.inr_per_year == null) cur.missing += 1
    else { cur.v += it.inr_per_year; cur.simulated ||= it.simulated }
    itemTotals.set(it.key, cur)
  }
  const billTotal = [...itemTotals.values()].reduce((s, it) => s + it.v, 0)
  const incomplete = bills.filter((b) => !b.complete).length
  const population = hexes.reduce((s, h) => s + (h.population ?? 0), 0)

  // fix-list: hypothetical night bus every 30 min
  const iv = interventionById('night-bus')
  const fix = wardFixList(data, ward, iv, 30, 5)
  const briefing = data.briefings?.wards[ward]
  const digStub = hexes.some((h) => (data.dig?.[h.h3_id]?.metrics as Record<string, unknown> | undefined)?.stub)
  // only entries with real (or simulated) roadworks data; a no_data entry means "unknown", not covered
  const digHexes = hexes.filter((h) => {
    const r = data.dig?.[h.h3_id]
    return r && !(r.metrics as Record<string, unknown> | undefined)?.no_data
  }).length
  const today = new Date().toISOString().slice(0, 10)

  const row = (k: string, v: string, note = '') => `<tr><th>${esc(k)}</th><td>${v}</td><td class="note">${esc(note)}</td></tr>`
  const gaps: string[] = []
  if (!bills.length) gaps.push('Money: no fiscal estimate for this ward yet (tax collections, land rates and population needed).')
  if (!population) gaps.push('Population: not yet estimated for this ward.')
  if (digStub) gaps.push('Disruption: placeholder numbers only; real roadworks data not yet collected.')
  else if (!digHexes) {
    // No permit-level score here, but the dig-once layer carries real public records (BMC tenders, flood spots).
    const real = hexes.map((h) => (data.dig?.[h.h3_id]?.metrics as Record<string, unknown> | undefined)?.real as
      Record<string, unknown> | undefined).filter(Boolean) as Record<string, unknown>[]
    const named = Math.max(0, ...real.map((r) => Number(r.tender_roads_named_in_ward) || 0))
    const placedM = real.reduce((s, r) => s + (Number(r.tender_road_m) || 0), 0)
    const tenders = [...new Set(real.flatMap((r) => (r.tenders as string[] | undefined) ?? []))]
    const floods = [...new Set(real.map((r) => r.flood_spot as string | undefined).filter(Boolean))]
    const schools = real.reduce((s, r) => s + (Number(r.schools_on_main_roads) || 0), 0)
    const onRecord = [
      named ? `${named} roads in BMC tender ${tenders.join(', ') || 'lists'}${placedM ? ` (${(placedM / 1000).toFixed(1)} km placed on the map)` : ''}` : '',
      floods.length ? `waterlogging reported at ${floods.join('; ')}` : '',
      schools ? `${schools} schools on main roads` : '',
    ].filter(Boolean)
    gaps.push(onRecord.length
      ? `Disruption: no score yet, because roadwork permits aren't public for this ward. On record: ${onRecord.join('; ')}.`
      : 'Disruption: no score and no public roadworks records for this ward yet (roadwork permits aren’t public).')
  }
  else if (digHexes < hexes.length) gaps.push(`Disruption: roadworks data covers ${digHexes} of ${hexes.length} hexagons so far.`)
  if (incomplete) gaps.push(`Money: ${incomplete} of ${bills.length} hexagons have an incomplete bill (a layer hasn't covered them yet), so the bill total is a minimum.`)
  if (noStop) gaps.push(`${noStop} hexagons have no transit stop within 1.2 km in the timetable data (often uninhabited land; some may be gaps in the bus feed) and are left out of the figures.`)

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ward report · ${esc(name)} (${esc(ward)}) · The Invisible Bill</title>
<style>
  :root { --ink:#0f1724; --ink2:#3d4b5f; --ink3:#6a788c; --line:#d7dee8; --accent:#0e8fb8; --bad:#c0392b; --good:#23935f; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 13px/1.5 Inter, system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--ink); background: #fff; }
  main { max-width: 780px; margin: 0 auto; padding: 32px 28px 40px; }
  header { border-bottom: 2px solid var(--ink); padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; gap: 16px; align-items: flex-end; }
  h1 { font-size: 22px; margin: 2px 0 0; }
  h2 { font-size: 12px; letter-spacing: .12em; text-transform: uppercase; color: var(--ink3); margin: 20px 0 6px; }
  .eyebrow { font: 600 10px ui-monospace, Consolas, monospace; letter-spacing: .14em; color: var(--accent); text-transform: uppercase; }
  .meta { font-size: 11px; color: var(--ink3); text-align: right; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid var(--line); }
  .kpis div { padding: 10px 12px; border-right: 1px solid var(--line); } .kpis div:last-child { border-right: 0; }
  .kpis b { display: block; font-size: 22px; font-variant-numeric: tabular-nums; } .kpis span { font-size: 10.5px; color: var(--ink3); }
  .bad { color: var(--bad); } .good { color: var(--good); }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th, td { text-align: left; padding: 5px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { font-weight: 600; width: 38%; } td.note { color: var(--ink3); font-size: 11px; }
  p { margin: 6px 0; color: var(--ink2); }
  .ai { border-left: 3px solid #8b6fd6; padding: 4px 0 4px 12px; }
  .tag { display: inline-block; font: 600 9.5px ui-monospace, Consolas, monospace; letter-spacing: .1em; padding: 1px 5px; border: 1px solid currentColor; border-radius: 2px; }
  ul { margin: 4px 0; padding-left: 18px; color: var(--ink2); }
  footer { margin-top: 22px; padding-top: 10px; border-top: 1px solid var(--line); font-size: 10.5px; color: var(--ink3); }
  .print { position: fixed; top: 14px; right: 14px; padding: 8px 14px; border: 1px solid var(--ink); background: #fff; font: 600 12px Inter, sans-serif; cursor: pointer; }
  @media print { .print { display: none; } main { padding: 0; } }
</style></head><body>
<button class="print" onclick="window.print()">Print / Save as PDF</button>
<main>
<header>
  <div><div class="eyebrow">The Invisible Bill · Ward report</div><h1>${esc(name)} <span style="color:var(--ink3);font-weight:500">· ${esc(ward)}</span></h1></div>
  <div class="meta">${esc(label)}<br>Prepared ${today}<br>${hexes.length} hexagons analysed</div>
</header>

<div class="kpis">
  <div><b class="bad">${nightPct ?? '—'}%</b><span>night trips (00:30) with no transit within 3 h</span></div>
  <div><b>${stranded}</b><span>areas where no job site is reachable after midnight</span></div>
  <div><b>${early}</b><span>trips impossible at 05:00</span></div>
  <div><b>${bills.length ? crore(billTotal) : '—'}</b><span>invisible bill per year${bills.length ? (incomplete ? ` so far (${incomplete} of ${bills.length} areas incomplete)` : ` (${bills.length} areas)`) : ' (not yet estimated)'}</span></div>
</div>

${briefing ? `<h2>Briefing <span class="tag" style="color:#8b6fd6">AI-GENERATED</span></h2>
<div class="ai">${briefing.briefing.map((p) => `<p>${esc(p)}</p>`).join('')}
<p style="font-size:10.5px;color:var(--ink3)">Written by Claude from this ward's facts on ${esc(data.briefings!.generated)}; every number was checked against the data.</p></div>` : ''}

<h2>People's time · night shift</h2>
<table>
${row('Trips checked', `${trips.toLocaleString('en-IN')}`, `${served} areas with transit × the analysed job sites`)}
${row('No transit within 3 hours at 00:30', `<span class="bad">${night.toLocaleString('en-IN')} (${nightPct ?? '—'}%)</span>`, 'the alternative is a paid auto-rickshaw')}
${row('Fully stranded areas after midnight', `${stranded}`, 'no job site reachable')}
${row('Trips impossible at 05:00', `${early}`, 'early shift: mostly slower, not impossible')}
</table>

${typeCounts.size ? `<h2>Neighbourhood types <span class="tag" style="color:#8b6fd6">MACHINE LEARNING</span></h2>
<table>${[...typeCounts.entries()].sort((a, b) => b[1] - a[1]).map(([n, c]) => row(n, `${c} areas`)).join('')}</table>
<p style="font-size:10.5px;color:var(--ink3)">Groups found by k-means clustering on each area's transit profile (k = ${data.typologies!.model.k}, silhouette ${data.typologies!.model.silhouette}).</p>` : ''}

<h2>Money · the invisible bill</h2>
${bills.length ? `<table>
${[...itemTotals.values()].map((it) => row(it.label, crore(it.v), [
  it.simulated ? (digStub && it.label.includes('dig') ? 'SAMPLE: placeholder data' : 'simulated permits on real roads') : '',
  it.missing ? `not yet available for ${it.missing} of ${bills.length} areas` : '',
].filter(Boolean).join('; '))).join('')}
${row(incomplete ? 'Total so far (minimum)' : 'Total per year', `<b>${crore(billTotal)}</b>`, population ? `≈ ₹${Math.round(billTotal / population).toLocaleString('en-IN')} per resident (${population.toLocaleString('en-IN')} residents)` : '')}
</table>` : '<p>No fiscal estimate for this ward yet.</p>'}

<h2>Where one fix helps most <span class="tag" style="color:var(--ink3)">HYPOTHETICAL</span></h2>
${fix && fix.entries.length ? `<p>A night bus every 30 minutes, assumed to follow the daytime route (demonstration model, not a timetable study; gains are an upper bound). ${fix.placesHelped} places in the ward would gain; the top five:</p>
<table>${fix.entries.map((e, i) => row(
    `${i + 1}. ${e.place}`,
    `<span class="good">+${e.gained} job sites</span>`,
    `${e.strandedBefore} of ${e.total} unreachable today${e.avgNewMin != null ? ` · ~${Math.round(e.avgNewMin)} min to the reconnected sites` : ''} · ${e.h3}`,
  )).join('')}
${row('Across the whole ward', `${fix.wardStrandedBefore.toLocaleString('en-IN')} → <span class="good">${fix.wardStrandedAfter.toLocaleString('en-IN')}</span> unreachable trips`, `of ${fix.wardTrips.toLocaleString('en-IN')}`)}
</table>` : '<p>No gain from this intervention in this ward.</p>'}

<h2>What we don't know yet</h2>
<ul>${gaps.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>

<footer>
Method: door-to-door public-transport travel times on community timetables (suburban rail, metro, BEST/NMMT/TMT/KDMT bus), connection-scan routing, walk ≤ 1.2 km, 3-hour window, at 05:00, 11:00 and 00:30. Figures are preliminary and should be validated before quoting.
Sources: Datameet ward boundaries; TracksideTransport rail and metro GTFS; croyla/mumbai-gtfs bus GTFS; © OpenStreetMap contributors; BMC ward tax collections (fiscal layer).
</footer>
</main></body></html>`
}

/** Opens the report in a new tab; falls back to downloading the file if pop-ups are blocked. */
export function openWardReport(data: AppData, ward: string) {
  const html = buildWardReport(data, ward)
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
  const w = window.open(url, '_blank')
  if (!w) {
    const a = document.createElement('a')
    a.href = url
    a.download = `ward-report-${ward.replace('/', '-')}.html`
    a.click()
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
