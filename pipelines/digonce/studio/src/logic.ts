// What-if logic: re-clustering (sliders), merging clusters, re-scoring hexes, the permit check and resident notices.
// Mirrors pipelines/digonce/analyze.py; anything approximate is labelled "estimate" in the UI.
import {
  addDays, AgencyId, Cluster, d, daysBetween, DAY, fmtDateY, inr, num, Permit, Road, SHORT_AGENCY, World,
} from "./data";

// ------------------------------------------------------------------------------------ maths
function erf(x: number) { // Abramowitz-Stegun 7.1.26
  const s = Math.sign(x); x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
export function pOpenOnCutoff(start: string, durationD: number, cutoff: string, median: number, sigma: number) {
  const toCut = daysBetween(start, cutoff);
  if (toCut <= 0) return 1;
  const x = toCut / Math.max(durationD, 1);
  const z = (Math.log(x) - Math.log(median)) / sigma;
  return 0.5 * (1 - erf(z / Math.SQRT2));
}

// ---------------------------------------------------------------------------- re-clustering
export interface ClusterView extends Cluster { approx: boolean }

export function buildClusters(w: World, distanceM: 50 | 100, windowD: number): ClusterView[] {
  if (distanceM === 50 && windowD === 90) return w.clusters.map((c) => ({ ...c, approx: false }));
  const parent = new Map<string, string>();
  const find = (x: string): string => { let r = x; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(x, r); return r; };
  w.current.forEach((p) => parent.set(p.id, p.id));
  const used: typeof w.pairs = [];
  for (const pr of w.pairs) {
    const ov = distanceM === 50 ? pr.ov50 : pr.ov100;
    if (pr.gap_d > windowD || ov < pr.need) continue;
    const a = find(pr.a), b = find(pr.b);
    if (a !== b) { parent.set(a, b); used.push(pr); }
  }
  const groups = new Map<string, string[]>();
  w.current.forEach((p) => { const r = find(p.id); groups.set(r, [...(groups.get(r) ?? []), p.id]); });
  const rates = w.summary.rates;
  const out: ClusterView[] = [];
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const ps = members.map((m) => w.byId.get(m)!).sort((a, b) => a.start.localeCompare(b.start));
    const set = new Set(members);
    let dup = 0, dupInr = 0;
    for (const pr of used) {
      if (!set.has(pr.a)) continue;
      const later = [w.byId.get(pr.a)!, w.byId.get(pr.b)!].sort((a, b) => b.start.localeCompare(a.start))[0];
      const ov = Math.min(distanceM === 50 ? pr.ov50 : pr.ov100, later.length_m);
      dup += ov; dupInr += ov * rates.reinstate_inr_per_m[later.surface];
    }
    const mergedD = Math.ceil(Math.max(...ps.map((p) => p.duration_d)) * rates.merged_duration_factor);
    let mStart = ps[0].start;
    if (mStart < w.summary.as_of) mStart = addDays(w.summary.as_of, 14);
    const order = [...members].sort((a, b) => w.byId.get(b)!.depth_m - w.byId.get(a)!.depth_m);
    const shares: Record<string, number> = {};
    const sumLen = ps.reduce((s, p) => s + p.length_m, 0);
    out.push({
      id: "", approx: true, members: ps.map((p) => p.id), agencies: [...new Set(ps.map((p) => p.agency))].sort() as AgencyId[],
      roads: [...new Set(ps.map((p) => p.road))].sort(), wards: [...new Set(ps.map((p) => p.ward))].sort(),
      segment_ids: [...new Set(ps.flatMap((p) => p.segment_ids))],
      windows: ps.map((p) => [p.start, p.planned_end]), span_days: daysBetween(ps[0].start, ps[ps.length - 1].start),
      trench_m: sumLen, dup_m: Math.round(dup), surface: ps.some((p) => p.surface === "cc") ? "cc" : "asphalt",
      savings_inr: Math.round(dupInr), savings_low_inr: Math.round(dupInr * 0.95), savings_high_inr: Math.round(dupInr * 1.1),
      closure_days_saved: Math.max(0, ps.reduce((s, p) => s + p.duration_d, 0) - mergedD),
      shop_days_saved: Math.max(0, ps.reduce((s, p) => s + p.shop_days, 0) - Math.max(...ps.map((p) => p.shops)) * mergedD),
      people_days_saved: Math.max(0, ps.reduce((s, p) => s + p.people_days, 0) - Math.max(...ps.map((p) => p.residents_250m)) * mergedD),
      redig_new_road: ps.some((p) => p.redig_new_road), crosses_cutoff_now: ps.filter((p) => p.crosses_cutoff).length,
      p_open_cutoff_now: Math.max(...ps.map((p) => p.p_open_cutoff)),
      merged: {
        order, start: mStart, end: addDays(mStart, mergedD), duration_d: mergedD,
        p_open_cutoff: pOpenOnCutoff(mStart, mergedD, w.summary.cutoff, rates.overrun_median, rates.overrun_sigma),
        shared_trench: true, compat_blocks: [],
      },
      stories: [...new Set(ps.map((p) => p.story).filter(Boolean) as string[])],
      hex_shares: shares,
    });
  }
  out.sort((a, b) => b.savings_inr - a.savings_inr);
  out.forEach((c, i) => { c.id = `S-${String(i + 1).padStart(3, "0")}`; });
  return out;
}

// ------------------------------------------------------------------------------- re-scoring
function pctRank(values: Map<string, number>): Map<string, number> {
  const nz = [...values.entries()].filter(([, v]) => v > 0).sort((a, b) => a[1] - b[1]);
  const out = new Map<string, number>([...values.keys()].map((k) => [k, 0]));
  // average rank for ties, like pandas rank(pct=True)
  let i = 0;
  while (i < nz.length) {
    let j = i;
    while (j + 1 < nz.length && nz[j + 1][1] === nz[i][1]) j++;
    const r = ((i + j) / 2 + 1) / nz.length * 100;
    for (let k = i; k <= j; k++) out.set(nz[k][0], r);
    i = j + 1;
  }
  return out;
}

export interface HexScore { score: number; waste: number; before: number }

/** Hex scores after the given clusters are merged (only exact pipeline clusters carry hex shares). */
export function rescore(w: World, merged: Cluster[]): Map<string, HexScore> {
  const waste = new Map<string, number>(), shop = new Map<string, number>(), people = new Map<string, number>(), risk = new Map<string, number>();
  for (const [h, v] of Object.entries(w.layer)) {
    waste.set(h, v.metrics.mergeable_savings_inr); shop.set(h, v.metrics.shop_days);
    people.set(h, v.metrics.people_days); risk.set(h, v.metrics.risk_raw);
  }
  for (const c of merged) {
    const ms = c.members.map((m) => w.byId.get(m)!);
    const openBefore = ms.reduce((s, p) => s + p.p_open_cutoff * p.length_m, 0);
    const openAfter = c.merged.p_open_cutoff * Math.max(...ms.map((p) => p.length_m));
    for (const [h, f] of Object.entries(c.hex_shares)) {
      waste.set(h, Math.max(0, (waste.get(h) ?? 0) - c.savings_inr * f));
      shop.set(h, Math.max(0, (shop.get(h) ?? 0) - c.shop_days_saved * f));
      people.set(h, Math.max(0, (people.get(h) ?? 0) - c.people_days_saved * f));
      risk.set(h, Math.max(0, (risk.get(h) ?? 0) - (openBefore - openAfter) * f));
    }
  }
  const pw = pctRank(waste), ps = pctRank(shop), pp = pctRank(people), pr = pctRank(risk);
  const out = new Map<string, HexScore>();
  for (const [h, v] of Object.entries(w.layer)) {
    const s = v.metrics.trench_m > 0 ? 0.4 * pw.get(h)! + 0.3 * ((ps.get(h)! + pp.get(h)!) / 2) + 0.3 * pr.get(h)! : 0;
    out.set(h, { score: Math.round(s), waste: waste.get(h)!, before: v.score });
  }
  return out;
}

// ------------------------------------------------------------------------------ permit check
export interface CheckInput { roads: Road[]; agency: AgencyId; start: string; duration: number }
export type Verdict = "sign" | "conditions" | "merge" | "refuse";
export interface Finding { level: "refuse" | "merge" | "warn" | "info"; title: string; detail: string }
export interface CheckResult {
  verdict: Verdict; findings: Finding[]; clashes: { p: Permit; gap: number; overlap: "before" | "during" | "after" }[];
  suggestion: null | { partner: Permit; start: string; end: string; duration: number; savingsInr: number; daysSaved: number };
  pOpen: number; residents: number; shops: number; lengthM: number; end: string;
}

export function sameRoadStretch(w: World, seed: Road, maxM = 350): Road[] {
  if (!seed.name) return [seed];
  const [sx, sy] = mid(seed);
  const k = Math.cos((sy * Math.PI) / 180) * 111_320;
  const out = w.roads.filter((r) => r.name === seed.name && r.ward === seed.ward && (() => {
    const [x, y] = mid(r); return Math.hypot((x - sx) * k, (y - sy) * 110_540) <= maxM;
  })());
  return out.length ? out : [seed];
}
function mid(r: Road): [number, number] { const p = r.paths[0]; return p[Math.floor(p.length / 2)]; }

export function checkPermit(w: World, inp: CheckInput, windowD = 90): CheckResult {
  const S = w.summary, R = S.rates;
  const end = addDays(inp.start, inp.duration);
  const lengthM = inp.roads.reduce((s, r) => s + r.len_m, 0);
  const near = new Set(inp.roads.flatMap((r) => r.near));
  const findings: Finding[] = [];
  const clashes: CheckResult["clashes"] = [];
  for (const id of near) {
    const p = w.byId.get(id);
    if (!p || p.season !== "current" || p.status === "completed") continue;
    const gap = p.start > end ? daysBetween(end, p.start) : inp.start > p.planned_end ? daysBetween(p.planned_end, inp.start) : 0;
    if (gap > windowD) continue;
    clashes.push({ p, gap, overlap: p.start > end ? "after" : inp.start > p.planned_end ? "before" : "during" });
  }
  clashes.sort((a, b) => a.gap - b.gap);
  const concreted = inp.roads.map((r) => r.concreted_on).filter(Boolean).sort().pop() ?? null;
  if (concreted) {
    const months = daysBetween(concreted, inp.start) / 30.4;
    if (months >= 0 && months <= R.redig_months)
      findings.push({ level: "refuse", title: `New concrete road: laid ${fmtDateY(concreted)}`, detail: `Digging ${Math.round(months)} months later breaks BMC's one-year no-dig rule and pays the concrete reinstatement rate (${inr(R.reinstate_inr_per_m.cc)}/m) again.` });
  }
  const roadWorks = clashes.filter((c) => c.p.agency === "bmc_rd");
  for (const c of roadWorks) {
    if (c.overlap === "after") findings.push({ level: "merge", title: `BMC road works due ${fmtDateY(c.p.start)}`, detail: `This road gets new surface ${c.gap} days after your trench closes. Lay the line before it, in the same window, or wait.` });
    else if (c.overlap === "before") findings.push({ level: "refuse", title: `Road resurfaced ${fmtDateY(c.p.planned_end)}`, detail: `Your trench would cut a surface only ${c.gap} days old.` });
  }
  const utilityClashes = clashes.filter((c) => c.p.agency !== "bmc_rd" && c.p.agency !== inp.agency);
  if (utilityClashes.length)
    findings.push({ level: "merge", title: `${utilityClashes.length} other ${utilityClashes.length === 1 ? "dig" : "digs"} on this stretch within ${windowD} days`, detail: utilityClashes.slice(0, 4).map((c) => `${SHORT_AGENCY[c.p.agency]} ${fmtDateY(c.p.start)}–${fmtDateY(c.p.planned_end)}`).join(" · ") });
  const pOpen = pOpenOnCutoff(inp.start, inp.duration, S.cutoff, R.overrun_median, R.overrun_sigma);
  if (inp.start > S.cutoff) findings.push({ level: "refuse", title: "Starts inside the monsoon", detail: `BMC wants roads motorable by ${fmtDateY(S.cutoff)}. Schedule after ${fmtDateY("2027-09-30")}.` });
  else if (pOpen >= 0.5) findings.push({ level: "refuse", title: `${Math.round(pOpen * 100)}% chance still open on ${fmtDateY(S.cutoff)}`, detail: `Planned end ${fmtDateY(end)}. Typical overruns are ${R.overrun_median}× the plan. Start earlier or split the work.` });
  else if (pOpen >= 0.2) findings.push({ level: "warn", title: `${Math.round(pOpen * 100)}% chance still open when the rain comes`, detail: "Ask for a fallback reinstatement plan before 15 May." });
  if (inp.start > S.freeze) findings.push({ level: "warn", title: `Starts after the ${fmtDateY(S.freeze)} freeze`, detail: "In 2025 BMC stopped new excavation from 22 Feb so works finish before the rain." });
  const minPipe = Math.min(...inp.roads.map((r) => r.pipe_m));
  if (minPipe <= 40) findings.push({ level: "warn", title: `Trunk water main ${minPipe} m away`, detail: "Register the dig on Call Before u Dig and get the Hydraulic Engineer to mark the main before excavation." });
  const air = S.aqi[inp.roads[0].ward];
  if (air && air.days_over_limit >= 5) findings.push({ level: "warn", title: `Poor air: ${air.days_over_limit} of the last ${air.days} days above the PM10 limit`, detail: "Cover spoil heaps and sprinkle water; BMC bans trenching in poor-air zones." });
  const residents = Math.max(...inp.roads.map((r) => r.residents));
  const shops = inp.roads.reduce((s, r) => s + r.shops, 0);
  findings.push({ level: "info", title: `${num(residents)} people live within 250 m · ${shops} shops face the trench`, detail: `${num(shops * inp.duration)} shop-days of trench outside shopfronts.` });

  let suggestion: CheckResult["suggestion"] = null;
  const partner = utilityClashes[0]?.p ?? roadWorks.find((c) => c.overlap === "after")?.p;
  if (partner) {
    const jointD = Math.ceil(Math.max(inp.duration, partner.duration_d) * R.merged_duration_factor);
    let start = partner.start < inp.start ? partner.start : inp.start;
    if (start < S.as_of) start = addDays(S.as_of, 14);
    const surface = inp.roads.some((r) => r.concreted_on) ? "cc" : "asphalt";
    suggestion = {
      partner, start, end: addDays(start, jointD), duration: jointD,
      savingsInr: Math.round(Math.min(lengthM, partner.length_m) * R.reinstate_inr_per_m[surface]),
      daysSaved: Math.max(0, inp.duration + partner.duration_d - jointD),
    };
  }
  const verdict: Verdict = findings.some((f) => f.level === "refuse") ? "refuse"
    : findings.some((f) => f.level === "merge") ? "merge" : findings.some((f) => f.level === "warn") ? "conditions" : "sign";
  return { verdict, findings, clashes, suggestion, pOpen, residents, shops, lengthM, end };
}

// --------------------------------------------------------------------------------- notices
export type Lang = "en" | "mr" | "hi";
const AG_MR: Record<AgencyId, string> = { mgl: "महानगर गॅस", aeml: "अदानी इलेक्ट्रिसिटी", telecom: "टेलिकॉम फायबर", bmc_hyd: "मनपा जलविभाग", bmc_swd: "मनपा मलनिःसारण विभाग", mmrda: "एमएमआरडीए मेट्रो", bmc_rd: "मनपा रस्ते विभाग" };
const AG_HI: Record<AgencyId, string> = { mgl: "महानगर गैस", aeml: "अदाणी इलेक्ट्रिसिटी", telecom: "टेलीकॉम फाइबर", bmc_hyd: "मनपा जल विभाग", bmc_swd: "मनपा सीवरेज विभाग", mmrda: "एमएमआरडीए मेट्रो", bmc_rd: "मनपा सड़क विभाग" };

export function notice(lang: Lang, c: Cluster, w: World, merged: boolean) {
  const road = c.roads[0], ward = c.wards[0], k = c.members.length;
  const ag = (m: Record<AgencyId, string>) => c.agencies.map((a) => m[a]).join(", ");
  const from = fmtDateY(merged ? c.merged.start : c.windows[0][0]);
  const to = fmtDateY(merged ? c.merged.end : c.windows[c.windows.length - 1][1]);
  const days = merged ? c.merged.duration_d : c.windows.reduce((s, [a, b]) => s + daysBetween(a, b), 0);
  void w;
  if (lang === "mr") return {
    title: `सूचना: ${road} येथे खोदकाम`,
    body: [`${ag(AG_MR)} यांचे काम ${from} ते ${to} या काळात होणार आहे.`,
      merged ? `सर्व विभाग एकाच वेळी, एकाच खड्ड्यात काम करतील. रस्ता ${k} वेळा ऐवजी एकदाच खोदला जाईल (${days} दिवस).` : `हा रस्ता ${k} वेळा खोदला जाणार आहे, एकूण ${days} दिवस.`,
      `तक्रार किंवा माहितीसाठी: ${ward} वॉर्ड कार्यालय, सहाय्यक अभियंता (देखभाल) · मनपा हेल्पलाइन 1916`],
  };
  if (lang === "hi") return {
    title: `सूचना: ${road} पर खुदाई`,
    body: [`${ag(AG_HI)} का काम ${from} से ${to} तक चलेगा।`,
      merged ? `सभी विभाग एक साथ, एक ही खुदाई में काम करेंगे। सड़क ${k} बार की जगह सिर्फ़ एक बार खोदी जाएगी (${days} दिन)।` : `यह सड़क ${k} बार खोदी जाएगी, कुल ${days} दिन।`,
      `शिकायत या जानकारी के लिए: ${ward} वार्ड कार्यालय, सहायक अभियंता (रखरखाव) · मनपा हेल्पलाइन 1916`],
  };
  return {
    title: `Notice: road works on ${road}`,
    body: [`${c.agencies.map((a) => SHORT_AGENCY[a]).join(", ")} will work here from ${from} to ${to}.`,
      merged ? `All of them will share one trench, so the road is dug once instead of ${k} times (${days} days).` : `This road will be dug ${k} separate times, ${days} days in all.`,
      `Questions or complaints: ${ward} ward office, Assistant Engineer (Maintenance) · BMC helpline 1916`],
  };
}

export const timelineDays = (from: string, to: string) => Math.round((d(to).getTime() - d(from).getTime()) / DAY);
