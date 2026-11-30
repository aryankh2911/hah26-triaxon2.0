// Dig-once what-if logic: monsoon odds, the "Before you sign" permit check, merge maths and resident notices.
// Mirrors pipelines/digonce/analyze.py; approximations are labelled in the UI.
import { addDays, daysBetween, fmtDateY, inr, num, SHORT_AGENCY } from './data'
import type { AgencyId, Cluster, DigWorld, Permit, Road } from './data'

function erf(x: number) { // Abramowitz-Stegun 7.1.26
  const s = Math.sign(x); x = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * x)
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)
  return s * y
}
/** P(trench still open on the cutoff) with lognormal overruns. */
export function pOpenOnCutoff(start: string, durationD: number, cutoff: string, median: number, sigma: number) {
  const toCut = daysBetween(start, cutoff)
  if (toCut <= 0) return 1
  const z = (Math.log(toCut / Math.max(durationD, 1)) - Math.log(median)) / sigma
  return 0.5 * (1 - erf(z / Math.SQRT2))
}

// ------------------------------------------------------------------------------------- merges
export interface MergeTotals { recovered: number; daysBack: number; openAfter: number; redigLeft: number }
export function mergeTotals(w: DigWorld, merged: Set<string>): MergeTotals {
  const ms = w.clusters.filter((c) => merged.has(c.id))
  const inMerged = new Set(ms.flatMap((c) => c.members))
  return {
    recovered: ms.reduce((s, c) => s + c.savings_inr, 0),
    daysBack: ms.reduce((s, c) => s + c.closure_days_saved, 0),
    openAfter: w.summary.kpis.expected_open_on_cutoff - ms.reduce((s, c) => s + c.members.reduce((t, id) => t + w.byId.get(id)!.p_open_cutoff, 0) - c.merged.p_open_cutoff, 0),
    redigLeft: w.current.filter((p) => p.redig_new_road && !inMerged.has(p.id)).length,
  }
}

/** Grouping of a cluster's digs by overlapping windows (the drag-to-merge desk). */
export interface DeskBar { id: string; start: number; dur: number }
export function trenchGroups(bars: DeskBar[]) {
  const order = [...bars].sort((a, b) => a.start - b.start)
  const groups: { start: number; end: number; ids: string[] }[] = []
  for (const b of order) {
    const last = groups[groups.length - 1]
    if (last && b.start <= last.end) { last.ids.push(b.id); last.end = Math.max(last.end, b.start + b.dur) }
    else groups.push({ start: b.start, end: b.start + b.dur, ids: [b.id] })
  }
  return groups
}

// ------------------------------------------------------------------------------ permit check
export interface CheckInput { roads: Road[]; agency: AgencyId; start: string; duration: number }
export type Verdict = 'sign' | 'conditions' | 'merge' | 'refuse'
export interface Finding { level: 'refuse' | 'merge' | 'warn' | 'info' | 'good'; title: string; detail: string }
export interface CheckResult {
  verdict: Verdict; findings: Finding[]; clashes: { p: Permit; gap: number; overlap: 'before' | 'during' | 'after' }[]
  suggestion: null | { partner: Permit; start: string; end: string; duration: number; savingsInr: number; daysSaved: number }
  pOpen: number; residents: number; shops: number; lengthM: number; end: string
}

export function sameRoadStretch(w: DigWorld, seed: Road, maxM = 350): Road[] {
  if (!seed.name) return [seed]
  const mid = (r: Road) => r.paths[0][Math.floor(r.paths[0].length / 2)]
  const [sx, sy] = mid(seed)
  const k = Math.cos((sy * Math.PI) / 180) * 111_320
  const out = w.roads.filter((r) => r.name === seed.name && r.ward === seed.ward && (() => {
    const [x, y] = mid(r); return Math.hypot((x - sx) * k, (y - sy) * 110_540) <= maxM
  })())
  return out.length ? out : [seed]
}

const overlaps = (a0: string, a1: string, b0: string, b1: string) => a0 <= b1 && b0 <= a1

export function checkPermit(w: DigWorld, inp: CheckInput, windowD = 90): CheckResult {
  const S = w.summary, R = S.rates
  const end = addDays(inp.start, inp.duration)
  const lengthM = inp.roads.reduce((s, r) => s + r.len_m, 0)
  const near = new Set(inp.roads.flatMap((r) => r.near))
  const findings: Finding[] = []
  const clashes: CheckResult['clashes'] = []
  for (const id of near) {
    const p = w.byId.get(id)
    if (!p || p.season !== 'current' || p.status === 'completed') continue
    const gap = p.start > end ? daysBetween(end, p.start) : inp.start > p.planned_end ? daysBetween(p.planned_end, inp.start) : 0
    if (gap > windowD) continue
    clashes.push({ p, gap, overlap: p.start > end ? 'after' : inp.start > p.planned_end ? 'before' : 'during' })
  }
  clashes.sort((a, b) => a.gap - b.gap)
  const concreted = inp.roads.map((r) => r.concreted_on).filter(Boolean).sort().pop() ?? null
  if (concreted) {
    const months = daysBetween(concreted, inp.start) / 30.4
    if (months >= 0 && months <= R.redig_months)
      findings.push({ level: 'refuse', title: `New concrete road, laid ${fmtDateY(concreted)}`, detail: `Digging ${Math.round(months)} months later breaks BMC's one-year no-dig rule and pays the concrete reinstatement rate (${inr(R.reinstate_inr_per_m.cc)} a metre) again.` })
  }
  const roadWorks = clashes.filter((c) => c.p.agency === 'bmc_rd')
  for (const c of roadWorks) {
    if (c.overlap === 'after') findings.push({ level: 'merge', title: `BMC road works due ${fmtDateY(c.p.start)}`, detail: `This road gets a new surface ${c.gap} days after your trench closes. Lay the line inside that window instead.` })
    else if (c.overlap === 'before') findings.push({ level: 'refuse', title: `Road resurfaced ${fmtDateY(c.p.planned_end)}`, detail: `Your trench would cut a surface only ${c.gap} days old.` })
    else findings.push({ level: 'merge', title: `BMC resurfaces this road ${fmtDateY(c.p.start)} – ${fmtDateY(c.p.planned_end)}`, detail: 'Dig inside the resurfacing window, before the new surface goes down.' })
  }
  const utilityClashes = clashes.filter((c) => c.p.agency !== 'bmc_rd' && c.p.agency !== inp.agency)
  if (utilityClashes.length)
    findings.push({ level: 'merge', title: `${utilityClashes.length} other ${utilityClashes.length === 1 ? 'dig' : 'digs'} on this stretch within ${windowD} days`, detail: utilityClashes.slice(0, 4).map((c) => `${SHORT_AGENCY[c.p.agency]} ${fmtDateY(c.p.start)} – ${fmtDateY(c.p.planned_end)}`).join(' · ') })
  const pOpen = pOpenOnCutoff(inp.start, inp.duration, S.cutoff, R.overrun_median, R.overrun_sigma)
  if (inp.start > S.cutoff) findings.push({ level: 'refuse', title: 'Starts inside the monsoon', detail: `Roads must be motorable by ${fmtDateY(S.cutoff)}. Schedule after 30 Sep 2027.` })
  else if (pOpen >= 0.5) findings.push({ level: 'refuse', title: `${Math.round(pOpen * 100)}% chance it's still open on ${fmtDateY(S.cutoff)}`, detail: `Planned end ${fmtDateY(end)}. Works here usually overrun by ${R.overrun_median}×. Start earlier or split the work.` })
  else if (pOpen >= 0.2) findings.push({ level: 'warn', title: `${Math.round(pOpen * 100)}% chance it's still open when the rain comes`, detail: 'Ask for a fallback reinstatement plan before 15 May.' })
  if (inp.start > S.freeze) findings.push({ level: 'warn', title: `Starts after the ${fmtDateY(S.freeze)} freeze`, detail: 'In 2025 BMC stopped new digging from 22 Feb so works finish before the rain.' })
  const flood = inp.roads.map((r) => r.flood_spot).find(Boolean)
  if (flood && overlaps(inp.start, end, ...S.drain_watch))
    findings.push({ level: 'warn', title: `Open in May beside ${flood}`, detail: 'A known waterlogging spot. Spoil from an open trench washes into the drains just before the first rain. Cover spoil and clear gullies daily.' })
  const schools = Math.max(...inp.roads.map((r) => r.schools ?? 0))
  if (schools && overlaps(inp.start, end, ...S.exam_window))
    findings.push({ level: 'warn', title: `Board exams: ${schools} school${schools > 1 ? 's' : ''} within 200 m`, detail: `SSC/HSC exams run ${fmtDateY(S.exam_window[0])} – ${fmtDateY(S.exam_window[1])}. No noisy work in exam hours; keep the school route open.` })
  const known = [...new Set(inp.roads.flatMap((r) => r.known_lines ?? []))]
  if (known.length)
    findings.push({ level: 'warn', title: `${known.length} known line${known.length > 1 ? 's' : ''} already under this stretch`, detail: `${known.join(' · ')}. From the record of past digs: hand-dig near these depths.` })
  const minPipe = Math.min(...inp.roads.map((r) => r.pipe_m))
  if (minPipe <= 40) findings.push({ level: 'warn', title: `Trunk water main ${minPipe} m away`, detail: 'Register on Call Before u Dig and have the Hydraulic Engineer mark the main before excavation.' })
  const residents = Math.max(...inp.roads.map((r) => r.residents))
  const shops = inp.roads.reduce((s, r) => s + r.shops, 0)
  if (inp.agency !== 'bmc_rd')
    findings.push({ level: 'good', title: `Lay ${S.ducts.count} spare ducts while it's open`, detail: `About ${inr(S.ducts.count * lengthM * S.ducts.inr_per_m)} now, so the next fibre or power line goes in without cutting this road again.` })
  findings.push({ level: 'info', title: `${num(residents)} people live within 250 m · ${shops} shops face the trench`, detail: `${num(shops * inp.duration)} shop-days of trench outside shopfronts.` })

  let suggestion: CheckResult['suggestion'] = null
  const partner = utilityClashes[0]?.p ?? roadWorks.find((c) => c.overlap !== 'before')?.p
  if (partner) {
    const jointD = Math.ceil(Math.max(inp.duration, partner.duration_d) * R.merged_duration_factor)
    let start = partner.start < inp.start ? partner.start : inp.start
    if (start < S.as_of) start = addDays(S.as_of, 14)
    const surface = inp.roads.some((r) => r.concreted_on) ? 'cc' : 'asphalt'
    suggestion = {
      partner, start, end: addDays(start, jointD), duration: jointD,
      savingsInr: Math.round(Math.min(lengthM, partner.length_m) * R.reinstate_inr_per_m[surface]),
      daysSaved: Math.max(0, inp.duration + partner.duration_d - jointD),
    }
  }
  const verdict: Verdict = findings.some((f) => f.level === 'refuse') ? 'refuse'
    : findings.some((f) => f.level === 'merge') ? 'merge' : findings.some((f) => f.level === 'warn') ? 'conditions' : 'sign'
  return { verdict, findings, clashes, suggestion, pOpen, residents, shops, lengthM, end }
}

// --------------------------------------------------------------------------------- notices
export type Lang = 'en' | 'mr' | 'hi'
const AG_MR: Record<AgencyId, string> = { mgl: 'महानगर गॅस', aeml: 'अदानी इलेक्ट्रिसिटी', telecom: 'टेलिकॉम फायबर', bmc_hyd: 'मनपा जलविभाग', bmc_swd: 'मनपा मलनिःसारण विभाग', mmrda: 'एमएमआरडीए मेट्रो', bmc_rd: 'मनपा रस्ते विभाग' }
const AG_HI: Record<AgencyId, string> = { mgl: 'महानगर गैस', aeml: 'अदाणी इलेक्ट्रिसिटी', telecom: 'टेलीकॉम फाइबर', bmc_hyd: 'मनपा जल विभाग', bmc_swd: 'मनपा सीवरेज विभाग', mmrda: 'एमएमआरडीए मेट्रो', bmc_rd: 'मनपा सड़क विभाग' }

export function notice(lang: Lang, c: Cluster, merged: boolean) {
  const road = c.roads[0], ward = c.wards[0], k = c.members.length
  const ag = (m: Record<AgencyId, string>) => c.agencies.map((a) => m[a]).join(', ')
  const from = fmtDateY(merged ? c.merged.start : c.windows[0][0])
  const to = fmtDateY(merged ? c.merged.end : c.windows[c.windows.length - 1][1])
  const days = merged ? c.merged.duration_d : c.windows.reduce((s, [a, b]) => s + daysBetween(a, b), 0)
  if (lang === 'mr') return {
    title: `सूचना: ${road} येथे खोदकाम`,
    body: [`${ag(AG_MR)} यांचे काम ${from} ते ${to} या काळात होणार आहे.`,
      merged ? `सर्व विभाग एकाच वेळी, एकाच खड्ड्यात काम करतील. रस्ता ${k} वेळा ऐवजी एकदाच खोदला जाईल (${days} दिवस).` : `हा रस्ता ${k} वेळा खोदला जाणार आहे, एकूण ${days} दिवस.`,
      `तक्रार किंवा माहितीसाठी: ${ward} वॉर्ड कार्यालय, सहाय्यक अभियंता (देखभाल) · मनपा हेल्पलाइन 1916`],
  }
  if (lang === 'hi') return {
    title: `सूचना: ${road} पर खुदाई`,
    body: [`${ag(AG_HI)} का काम ${from} से ${to} तक चलेगा।`,
      merged ? `सभी विभाग एक साथ, एक ही खुदाई में काम करेंगे। सड़क ${k} बार की जगह सिर्फ़ एक बार खोदी जाएगी (${days} दिन)।` : `यह सड़क ${k} बार खोदी जाएगी, कुल ${days} दिन।`,
      `शिकायत या जानकारी के लिए: ${ward} वार्ड कार्यालय, सहायक अभियंता (रखरखाव) · मनपा हेल्पलाइन 1916`],
  }
  return {
    title: `Notice: road works on ${road}`,
    body: [`${c.agencies.map((a) => SHORT_AGENCY[a]).join(', ')} will work here from ${from} to ${to}.`,
      merged ? `All of them will share one trench, so the road is dug once instead of ${k} times (${days} days).` : `This road will be dug ${k} separate times, ${days} days in all.`,
      `Questions or complaints: ${ward} ward office, Assistant Engineer (Maintenance) · BMC helpline 1916`],
  }
}
