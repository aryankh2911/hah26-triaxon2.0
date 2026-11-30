// "Ask Dig Once" core: tools over the dig-once outputs (data/out) and the Claude tool loop.
// Used by server/chat.mjs (local, npm run chat) and api/chat.mjs (Vercel function).
// Claude answers only from tool results over our own files. Without credentials it falls back to
// deterministic answers from the same tools, so the demo never breaks.
import Anthropic from '@anthropic-ai/sdk'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
// data/out in the repo; on Vercel the function ships the synced copy in web/public/data
const OUT = [process.env.DIG_DATA_DIR, resolve(here, '..', '..', 'data', 'out'), resolve(here, '..', 'public', 'data'), resolve(process.cwd(), 'public', 'data')]
  .find((d) => d && existsSync(join(d, 'digonce', 'summary.json')))
const MODEL = 'claude-opus-5-5'

// ------------------------------------------------------------------------------------------ data
const read = (f) => JSON.parse(readFileSync(join(OUT, f), 'utf-8'))
const summary = read('digonce/summary.json')
const { clusters } = read('digonce/clusters.json')
const permits = read('digonce/permits.geojson').features.map((f) => ({ ...f.properties, geom: f.geometry }))
const roads = read('digonce/roads.geojson').features.map((f) => ({ ...f.properties, geom: f.geometry }))
const ctx = read('digonce/context.geojson').features.map((f) => ({ ...f.properties, geom: f.geometry }))
const current = permits.filter((p) => p.season === 'current')
const SHORT = { mgl: 'MGL gas', aeml: 'Adani power', telecom: 'Telecom fibre', bmc_hyd: 'BMC water', bmc_swd: 'BMC sewer', mmrda: 'Metro diversion', bmc_rd: 'BMC road works' }
const WARD_WORDS = { 'L': ['kurla', 'saki naka', 'sakinaka', 'chandivali', 'l ward'], 'K/E': ['andheri', 'marol', 'jb nagar', 'k east', 'k/e', 'sahar', 'mahakali'], 'H/E': ['bandra east', 'santacruz', 'kalina', 'bkc', 'h east', 'h/e', 'vakola'] }

const pts = (g) => (g.type === 'Point' ? [g.coordinates] : g.type === 'LineString' ? g.coordinates : g.coordinates.flat())
const metres = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 110540)
const minDist = (geom, p) => Math.min(...pts(geom).map((q) => metres(q, p)))
const inr = (n) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} crore` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} lakh` : `₹${Math.round(n).toLocaleString('en-IN')}`)
const brief = (p) => ({
  id: p.id, road: p.road, ward: p.ward, agency: SHORT[p.agency], start: p.start, planned_end: p.planned_end, status: p.status,
  length_m: p.length_m, clash_cluster: p.cluster, reinstatement: inr(p.reinstate_inr), chance_open_on_31_may: Math.round(p.p_open_cutoff * 100) + '%',
  flags: [p.redig_new_road && 'digs a road concreted < 12 months ago', p.status === 'overdue' && `${p.overdue_days} days past deadline`,
    p.drain_risk && `open in May near waterlogging spot ${p.drain_risk}`, p.exam_clash && 'beside schools during board exams',
    ...(p.strike ?? []), p.approval === 'deemed' && 'deemed approval (no clash check)'].filter(Boolean),
  shops_at_trench: p.shops, contractor: p.contractor,
})

/** Resolve a place name to a point or a ward. */
function locate(place) {
  const q = String(place ?? '').toLowerCase().trim()
  if (!q) return null
  const exact = roads.find((r) => r.name?.toLowerCase() === q)
  if (!exact) for (const [ward, words] of Object.entries(WARD_WORDS)) if (words.some((w) => q === w || q === `${w} east` || q === `${w} west`)) return { label: summary.wards[ward] ?? ward, ward }
  const hit = exact ?? roads.find((r) => r.name?.toLowerCase().includes(q))
    ?? ctx.find((c) => c.name?.toLowerCase().includes(q)) ?? summary.flood_spots.find((f) => f.name.toLowerCase().includes(q))
  if (hit) {
    if (hit.lnglat) return { label: hit.name, point: hit.lnglat }
    const ps = pts(hit.geom)
    return { label: hit.name, point: ps[Math.floor(ps.length / 2)], road: hit.sid ? hit.name : undefined }
  }
  for (const [ward, words] of Object.entries(WARD_WORDS)) if (words.some((w) => q.includes(w))) return { label: summary.wards[ward] ?? ward, ward }
  return null
}

// ----------------------------------------------------------------------------------------- tools
const TOOLS = [
  {
    name: 'find_digs_near', strict: true,
    description: 'Road digs (trench permits) this season near a place in wards K-East, H-East and L of Mumbai: a road name, an area (Kurla, Andheri East, Santacruz East, BKC, Saki Naka), a station, school or hospital name. Optionally limit to digs open between two dates (YYYY-MM-DD). Returns up to 12 digs sorted by start date.',
    input_schema: { type: 'object', additionalProperties: false, required: ['place', 'from', 'to'], properties: {
      place: { type: 'string', description: 'Place, road or area name as the user said it' },
      from: { type: 'string', description: 'Start of the period, YYYY-MM-DD, or empty string for the whole season' },
      to: { type: 'string', description: 'End of the period, YYYY-MM-DD, or empty string' },
    } },
  },
  {
    name: 'explain_clash', strict: true,
    description: 'Explain a road that is dug several times (a clash cluster): which agencies, dates, money re-spent, the merged plan and its savings. Accepts a road name or a cluster id like C-001. Empty string returns the top 5 clashes.',
    input_schema: { type: 'object', additionalProperties: false, required: ['road_or_id'], properties: { road_or_id: { type: 'string' } } },
  },
  {
    name: 'check_permit', strict: true,
    description: 'Run the "before you sign" check for a proposed dig: clashes with other agencies, recently concreted road, monsoon odds, freeze, waterlogging spots, board exams, known underground lines. Agency is one of mgl, aeml, telecom, bmc_hyd, bmc_swd, mmrda.',
    input_schema: { type: 'object', additionalProperties: false, required: ['road', 'agency', 'start', 'days'], properties: {
      road: { type: 'string' }, agency: { type: 'string', enum: ['mgl', 'aeml', 'telecom', 'bmc_hyd', 'bmc_swd', 'mmrda'] },
      start: { type: 'string', description: 'YYYY-MM-DD' }, days: { type: 'integer' },
    } },
  },
  {
    name: 'public_records', strict: true,
    description: 'Real public records for any of the nine wards (K/E Andheri East, H/E Bandra East, L Kurla, M/E Govandi/Mankhurd/Deonar, S Bhandup/Kanjurmarg, T Mulund, P/N Malad/Malvani, R/S Kandivali/Charkop, R/C Borivali): roads named in BMC road-works tenders (with tender id, date, link, and whether the road is placed on the map) and news-reported waterlogging spots. Optional road filter (part of a road name, or empty string). Use this for questions about planned road works or flooding, and for wards outside K/E, H/E and L.',
    input_schema: { type: 'object', additionalProperties: false, required: ['ward', 'road'], properties: { ward: { type: 'string', description: 'Ward code like M/E, or an area name like Govandi' }, road: { type: 'string' } } },
  },
  {
    name: 'season_stats', strict: true,
    description: 'Season totals for one ward (L, K/E, H/E) or all three (empty string): permits, clashes, money re-spent, monsoon risk, overdue trenches, contractors\' track record, air quality, hidden-cost counts.',
    input_schema: { type: 'object', additionalProperties: false, required: ['ward'], properties: { ward: { type: 'string' } } },
  },
]

const between = (p, from, to) => (!from || p.planned_end >= from || p.status === 'overdue') && (!to || p.start <= to)

function findDigsNear({ place, from, to }) {
  const loc = locate(place)
  if (!loc) return { error: `I couldn't place "${place}" in wards K-East, H-East or L.` }
  let list
  if (loc.point) list = current.map((p) => ({ p, d: minDist(p.geom, loc.point) })).filter((x) => x.d <= (loc.road ? 150 : 700)).map((x) => x.p)
  else list = current.filter((p) => p.ward === loc.ward)
  list = list.filter((p) => between(p, from, to)).sort((a, b) => a.start.localeCompare(b.start))
  return { place: loc.label, ward: loc.ward, as_of: summary.as_of, count: list.length, digs: list.slice(0, 12).map(brief), simulated: true }
}

function explainClash({ road_or_id }) {
  const q = String(road_or_id ?? '').toLowerCase()
  const pick = (c) => ({
    id: c.id, road: c.roads.join(', '), wards: c.wards, digs: c.members.map((id) => brief(permits.find((p) => p.id === id))),
    dug_times: c.members.length, span_days: c.span_days + 1, re_spent_avoidable: `${inr(c.savings_low_inr)} to ${inr(c.savings_high_inr)}`,
    closure_days_saved: c.closure_days_saved, shop_days_saved: c.shop_days_saved, road_concreted_recently: c.redig_new_road,
    chance_open_on_31_may_now: Math.round(c.p_open_cutoff_now * 100) + '%',
    merged_plan: { window: `${c.merged.start} to ${c.merged.end}`, days: c.merged.duration_d, order_deepest_first: c.merged.order.map((id) => SHORT[permits.find((p) => p.id === id).agency]), chance_open_on_31_may: Math.round(c.merged.p_open_cutoff * 100) + '%' },
    story: c.stories[0] ?? null,
  })
  if (!q) return { top: clusters.slice(0, 5).map(pick) }
  const c = clusters.find((x) => x.id.toLowerCase() === q) ?? clusters.find((x) => x.roads.some((r) => r.toLowerCase().includes(q)))
  return c ? pick(c) : { error: `No road dug repeatedly matches "${road_or_id}".`, clashing_roads: clusters.map((x) => x.roads[0]) }
}

function checkPermitTool({ road, agency, start, days }) {
  const segs = roads.filter((r) => r.name && r.name.toLowerCase().includes(String(road).toLowerCase()))
  if (!segs.length) return { error: `No road named "${road}" in these wards.` }
  const end = new Date(Date.parse(start) + days * 86400000).toISOString().slice(0, 10)
  const near = new Set(segs.flatMap((r) => r.near))
  const clashes = current.filter((p) => near.has(p.id) && p.agency !== agency && p.status !== 'completed' && p.start <= end && p.planned_end >= start).map(brief)
  const concreted = segs.map((r) => r.concreted_on).filter(Boolean).sort().pop()
  const months = concreted ? (Date.parse(start) - Date.parse(concreted)) / (30.4 * 86400000) : null
  const toCut = (Date.parse(summary.cutoff) - Date.parse(start)) / 86400000
  const x = toCut / Math.max(days, 1), z = (Math.log(Math.max(x, 1e-6)) - Math.log(summary.rates.overrun_median)) / summary.rates.overrun_sigma
  const erf = (v) => { const s = Math.sign(v); v = Math.abs(v); const t = 1 / (1 + 0.3275911 * v); return s * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-v * v)) }
  const pOpen = toCut <= 0 ? 1 : 0.5 * (1 - erf(z / Math.SQRT2))
  const flood = segs.map((r) => r.flood_spot).find(Boolean)
  const known = [...new Set(segs.flatMap((r) => r.known_lines ?? []))]
  const schools = Math.max(...segs.map((r) => r.schools ?? 0))
  const issues = []
  if (months != null && months >= 0 && months <= 12) issues.push(`road concreted ${concreted}: breaks the one-year no-dig rule`)
  if (clashes.length) issues.push(`${clashes.length} other agency digs overlap: merge into one joint permit`)
  if (pOpen >= 0.5) issues.push(`${Math.round(pOpen * 100)}% chance still open on 31 May`)
  if (start > summary.freeze) issues.push('starts after the 22 Feb freeze')
  if (flood && start <= summary.drain_watch[1] && end >= summary.drain_watch[0]) issues.push(`open in May near waterlogging spot ${flood}`)
  if (schools && start <= summary.exam_window[1] && end >= summary.exam_window[0]) issues.push(`${schools} schools within 200 m during board exams`)
  if (known.length) issues.push(`known lines underneath: ${known.join('; ')}`)
  const verdict = (months != null && months >= 0 && months <= 12) || pOpen >= 0.5 ? "don't sign" : clashes.length ? 'merge first' : issues.length ? 'sign with conditions' : 'sign'
  return { road: segs[0].name, agency: SHORT[agency], window: `${start} to ${end}`, verdict, issues, clashing_digs: clashes, recommend_spare_ducts: true, simulated: true }
}

function seasonStats({ ward }) {
  const w = ward && summary.wards[ward] ? ward : null
  const ps = w ? current.filter((p) => p.ward === w) : current
  const cs = w ? clusters.filter((c) => c.wards.includes(w)) : clusters
  return {
    scope: w ? summary.wards[w] : 'wards K-East, H-East and L', as_of: summary.as_of, days_to_31_may: summary.days_to_cutoff,
    permits: ps.length, trench_km: +(ps.reduce((s, p) => s + p.length_m, 0) / 1000).toFixed(1),
    roads_dug_repeatedly: cs.length, avoidable_re_spending: inr(cs.reduce((s, c) => s + c.savings_inr, 0)),
    likely_open_on_31_may: Math.round(ps.reduce((s, p) => s + p.p_open_cutoff, 0)), overdue: ps.filter((p) => p.status === 'overdue').map(brief),
    new_roads_re_dug: ps.filter((p) => p.redig_new_road).length, deemed_approvals: ps.filter((p) => p.approval === 'deemed').length,
    drain_risk: ps.filter((p) => p.drain_risk).length, exam_clashes: ps.filter((p) => p.exam_clash).length,
    contractors_most_often_late: summary.contractors.slice(0, 3), air: w ? summary.aqi[w] : summary.aqi, simulated: true,
  }
}

// real records (pipelines/digonce/real_signals.py -> records.json); optional, absent on older data
let records = null
try { records = read('digonce/records.json') } catch { records = null }
const AREA = { 'M/E': ['govandi', 'mankhurd', 'deonar', 'shivaji nagar', 'm/e', 'm east'], S: ['bhandup', 'kanjur', 'vikhroli', 'nahur', 's ward'], T: ['mulund', 't ward'],
  'P/N': ['malad', 'malvani', 'p/n', 'p north'], 'R/S': ['kandivali', 'kandivli', 'charkop', 'r/s', 'r south'], 'R/C': ['borivali', 'r/c', 'r central'] }
function wardOf(q) {
  const s = String(q ?? '').toLowerCase().trim()
  if (records && Object.keys(records).some((w) => w.toLowerCase() === s)) return Object.keys(records).find((w) => w.toLowerCase() === s)
  for (const [w, words] of Object.entries({ ...WARD_WORDS, ...AREA })) if (words.some((x) => s.includes(x))) return w
  return null
}
function publicRecords({ ward, road }) {
  if (!records) return { error: 'Public records file is not loaded.' }
  const w = wardOf(ward)
  if (!w) return { error: `Unknown ward "${ward}". Use a code like M/E or an area like Govandi.`, wards: Object.keys(records) }
  const r = records[w] ?? { tenders: {}, roads: [], flood_spots: [] }
  const q = String(road ?? '').toLowerCase().trim()
  const roads = r.roads.filter((x) => !q || x.road.toLowerCase().includes(q) || (x.osm_name ?? '').toLowerCase().includes(q))
  return {
    ward: w, source: 'BMC road-works tenders (public PDFs) and news reports; real records, not simulated',
    tenders: Object.entries(r.tenders).map(([id, t]) => ({ id, date: t.date, url: t.url })),
    roads_named: r.roads.length, roads_placed_on_map: r.roads.filter((x) => x.status.startsWith('located')).length,
    roads: roads.slice(0, 15).map((x) => ({ tender: x.tender, road: x.road, on_map: x.status.startsWith('located') })),
    flood_spots: r.flood_spots.map((f) => ({ name: f.name, note: f.note, source: f.source })),
    note: w === 'R/S' || w === 'R/C' ? 'No BMC tender with a road list was found for this ward yet.' : undefined,
  }
}

const RUN = { find_digs_near: findDigsNear, explain_clash: explainClash, check_permit: checkPermitTool, season_stats: seasonStats, public_records: publicRecords }

// ------------------------------------------------------------------------------------------ chat
const SYSTEM = `You are "Ask Dig Once", the assistant inside The Invisible Bill, a civic dashboard about road digging in Mumbai wards K-East (Andheri East), H-East (Bandra East / Santacruz East) and L (Kurla).
Answer questions from residents, shopkeepers and ward engineers about road digs, trenches and roadworks near them, why roads are dug repeatedly, and whether a dig should be approved.
For planned road works and flooding in any of the nine wards (including Govandi/Mankhurd, Bhandup, Mulund, Malad, Kandivali, Borivali), use public_records: those are real BMC tender lists, not simulated.
Use the tools for every fact. Answer only from tool results; if the tools don't cover something, say so plainly.
Cite permit ids (P-0123) or clash ids (C-001) for each dig you mention. Say once that the permits are simulated on real roads, when you first list digs.
Today in the dashboard is ${summary.as_of}; the monsoon cutoff is ${summary.cutoff}.
Reply in the language the user writes in (English, Marathi or Hindi). Keep answers short: under 120 words, plain sentences, a short list only for several digs. No markdown headings.`

let client = null
const hasCreds = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)
if (hasCreds) client = new Anthropic()

async function askClaude(history) {
  const messages = history.map((m) => ({ role: m.role, content: m.content }))
  const used = []
  for (let turn = 0; turn < 6; turn++) {
    const res = await client.beta.messages.create({
      model: MODEL, max_tokens: 4000, system: SYSTEM, tools: TOOLS, messages,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    })
    if (res.stop_reason === 'refusal') return { text: "I can't help with that one. Ask me about road digs, trenches or permits in these wards.", tools: used, model: res.model }
    if (res.stop_reason !== 'tool_use') {
      const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim()
      return { text: text || 'No answer.', tools: used, model: res.model }
    }
    messages.push({ role: 'assistant', content: res.content })
    const results = []
    for (const b of res.content) {
      if (b.type !== 'tool_use') continue
      used.push(b.name)
      let out
      try { out = RUN[b.name] ? RUN[b.name](b.input ?? {}) : { error: `unknown tool ${b.name}` } } catch (e) { out = { error: String(e?.message ?? e) } }
      results.push({ type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(out), is_error: Boolean(out?.error) })
    }
    messages.push({ role: 'user', content: results })
  }
  return { text: 'That needed too many lookups. Try a narrower question.', tools: used }
}

/** Offline answers: same tools, fixed wording. */
function offline(question) {
  const q = question.toLowerCase()
  const recWard = records && Object.entries(AREA).find(([, words]) => words.some((x) => q.includes(x)))?.[0]
  if (recWard) {
    const r = publicRecords({ ward: recWard, road: '' })
    const t = r.tenders.map((x) => `${x.id} (${x.date})`).join(', ')
    return `Ward ${r.ward}: ${t ? `${r.roads_named} roads are named in BMC road-works tender ${t}; ${r.roads_placed_on_map} are placed on the map. For example: ${r.roads.slice(0, 4).map((x) => x.road).join('; ')}.` : 'no BMC tender with a road list was found yet.'}${r.flood_spots.length ? ` Reported waterlogging: ${r.flood_spots.map((f) => f.name).join(', ')}.` : ''} These are real public records. Digging permits aren't public for this ward, so it has no dig score.`
  }
  const clash = clusters.find((c) => c.roads.some((r) => q.includes(r.toLowerCase())))
  if (clash && /why|again|twice|times|बार|वेळा/.test(q)) {
    const e = explainClash({ road_or_id: clash.id })
    return `${e.road} is dug ${e.dug_times} times in ${e.span_days} days (${e.digs.map((d) => `${d.agency} ${d.start}, ${d.id}`).join('; ')}). Merged into one trench from ${e.merged_plan.window}, it would save ${e.re_spent_avoidable} and ${e.closure_days_saved} closure days. Permits are simulated on real roads. (${e.id})`
  }
  const place = Object.values(WARD_WORDS).flat().find((n) => q.includes(n)) ?? roads.map((r) => r.name).filter(Boolean).sort((a, b) => b.length - a.length).find((n) => q.includes(n.toLowerCase()))
  if (place) {
    const r = findDigsNear({ place, from: summary.as_of, to: '' })
    if (r.error || !r.count) return `No digs found near ${place} from ${summary.as_of}.`
    return `Near ${r.place}, ${r.count} digs are open or planned from ${summary.as_of} (simulated permits on real roads):\n` + r.digs.slice(0, 6).map((d) => `• ${d.road}: ${d.agency}, ${d.start} to ${d.planned_end} (${d.id})${d.flags.length ? ' · ' + d.flags[0] : ''}`).join('\n')
  }
  const s = seasonStats({ ward: '' })
  return `This season: ${s.permits} permits, ${s.trench_km} km of trench, ${s.roads_dug_repeatedly} roads dug repeatedly, ${s.avoidable_re_spending} avoidable. Ask about a road or an area like Kurla or Andheri East. (Offline answers: add ANTHROPIC_API_KEY for full chat.)`
}

/** Shared request handler: GET health or POST {messages}. Returns [status, body]. */
export async function handle(method, path, raw) {
  if (method === 'GET' && path.endsWith('/health')) return [200, { ok: true, ai: Boolean(client), model: client ? MODEL : null }]
  if (method !== 'POST') return [404, { error: 'not found' }]
  if (raw.length > 64_000) return [413, { error: 'too long' }]
  let history
  try {
    history = (typeof raw === 'string' ? JSON.parse(raw) : raw).messages
    if (!Array.isArray(history) || !history.length) throw new Error('messages required')
    history = history.slice(-12).filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.length < 4000)
  } catch (e) { return [400, { error: String(e.message) }] }
  const last = history[history.length - 1]?.content ?? ''
  if (!client) return [200, { text: offline(last), mode: 'offline' }]
  try {
    const out = await askClaude(history)
    return [200, { ...out, mode: 'ai' }]
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) { client = null; return [200, { text: offline(last), mode: 'offline', note: 'API key rejected; using offline answers' }] }
    if (e instanceof Anthropic.RateLimitError) return [200, { text: offline(last), mode: 'offline', note: 'Rate limited; offline answer' }]
    if (e instanceof Anthropic.APIError) return [200, { text: offline(last), mode: 'offline', note: `API error ${e.status}` }]
    return [200, { text: offline(last), mode: 'offline', note: 'Claude unreachable; offline answer' }]
  }
}

export const describe = () => (client ? `Claude ${MODEL}` : 'offline answers (no ANTHROPIC_API_KEY)')
