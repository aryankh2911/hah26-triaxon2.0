import type { ReactNode } from 'react'
import { ArrowRight, CircleSlash, FileText, MapPin, MousePointerClick, Sparkles } from 'lucide-react'
import { openWardReport } from '../report/wardReport'
import { FeedbackBox } from './FeedbackBox'
import type { AppData, LayerId, TimeKey } from '../types'
import { TIME_LABEL } from '../types'
import { LAYERS, layerDef, scoreFor, typeColor, NOROADS_COLOR } from '../layers/layers'
import { InvisibleBillReceipt } from './bill-receipt'
import { CATEGORY_META, GOOD_TRIP_MIN, explainTransit, hexAccess, nearLabel } from '../transit/accessibility'
import { areaName, inr, mins } from '../format'

interface Props {
  data: AppData
  layer: LayerId
  time: TimeKey
  selected: string | null
  emphasis: string | null
  onOpenWhatIf: () => void
}

const LAYER_KEYS = { fiscal: 'fiscal', dig: 'dig', transit: 'transit' } as const
const EMOJI = /^(💰|🚧|⏱️|⏱)\s*/u
const EMOJI_LAYER: Record<string, LayerId> = { '💰': 'fiscal', '🚧': 'dig', '⏱️': 'transit', '⏱': 'transit' }

export function Inspector({ data, layer, time, selected, emphasis, onOpenWhatIf }: Props) {
  if (!selected || !data.hexIndex[selected]) return <EmptyState />
  const info = data.hexIndex[selected]
  const combined = data.combined?.[selected]
  const def = layerDef(layer)
  const near = nearLabel(info)
  const access = layer === 'transit' ? hexAccess(data.transit, selected, time) : null
  const layerScore = scoreFor(data, layer, selected)
  const typ = data.typologies?.hexes[selected]
  const typCluster = typ ? data.typologies?.clusters.find((c) => c.id === typ.cluster) : undefined
  const severity = access ? CATEGORY_META[access.category]
    : layer === 'types' ? (typCluster ? { label: 'Typed', color: typeColor(typCluster.id) } : CATEGORY_META.nodata)
    : layer === 'fiscal' && layerScore == null && (data.fiscal?.[selected]?.metrics as Record<string, unknown> | undefined)?.no_roads
      ? { label: 'No BMC roads', color: NOROADS_COLOR }
      : bandFor(layerScore)
  const briefing = data.briefings?.wards[info.ward]

  return (
    <div key={`${selected}-${layer}`} className="anim-fade-up flex flex-col">
      {/* identity */}
      <div className="px-4 pt-4 pb-3 border-b border-line-soft">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-bold tracking-[0.18em] text-transit">WHY IS THIS RED?</h2>
          <span className="rounded-[2px] px-1.5 py-0.5 text-[9.5px] font-bold tracking-[0.12em] text-bg" style={{ background: severity.color }}>
            {severity.label.toUpperCase()}
          </span>
        </div>
        <div className="mt-2.5 text-[17px] font-semibold leading-tight text-ink">{areaName(info.wardLabel)}</div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-3">
          <span className="font-mono text-ink-2">{info.ward}</span>
          <span>·</span>
          <span className="font-mono">{info.h3_id}</span>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-ink-2">
          {near && <span className="flex items-center gap-1"><MapPin size={11} className="text-ink-3" />{near}</span>}
          {info.population != null && <span className="num">≈ {info.population.toLocaleString('en-IN')} residents</span>}
        </div>
        <button
          onClick={() => openWardReport(data, info.ward)}
          className="mt-2 flex items-center gap-1.5 rounded-[3px] border border-line px-2 py-1 text-[10.5px] font-semibold tracking-[0.08em] text-ink-2 hover:border-ink-3 hover:text-ink transition-colors"
          title="One-page report for this ward: print it or save it as a PDF"
        >
          <FileText size={11} /> WARD REPORT · {info.ward}
        </button>
        {info.derived && (
          <p className="mt-2 rounded-[2px] border border-line bg-panel-2 px-2 py-1.5 text-[10.5px] leading-snug text-ink-3">
            New ward: not yet in the team's hexagon grid. Population, Money and Disruption arrive when those pipelines are re-run.
          </p>
        )}
      </div>

      {/* hidden cost score */}
      {combined && (
        <Block title="Hidden Cost Score" right={<span className="text-[10px] text-ink-3">team score · equal weights</span>}>
          <div className="flex items-end gap-3">
            <div className="text-[34px] font-semibold leading-none num" style={{ color: bandFor(combined.total).color }}>{combined.total ?? '—'}</div>
            <div className="pb-1 text-[10.5px] text-ink-3">/ 100</div>
          </div>
          <div className="mt-2.5 flex flex-col gap-1.5">
            {(['fiscal', 'dig', 'transit'] as const).map((k) => {
              const l = LAYERS.find((x) => x.id === LAYER_KEYS[k])!
              const v = combined.breakdown?.[k]
              const stub = combined.stub_layers?.includes(k)
              return (
                <div key={k} className={`flex items-center gap-2 ${layer === k ? '' : 'opacity-75'}`}>
                  <span className="w-[78px] text-[10.5px] text-ink-2 uppercase tracking-wide">{l.short === 'Transit' ? 'Time' : l.short}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-bg">
                    <div className="bar-grow h-full rounded-full" style={{ width: `${v ?? 0}%`, background: stub ? `repeating-linear-gradient(45deg, ${l.accent}, ${l.accent} 3px, transparent 3px, transparent 6px)` : l.accent }} />
                  </div>
                  <span className="w-6 text-right font-mono text-[11px] num text-ink">{v ?? '—'}</span>
                  {stub && <span className="text-[8.5px] font-bold tracking-wider text-warn">STUB</span>}
                </div>
              )
            })}
          </div>
        </Block>
      )}

      {/* Aryan's Invisible Bill: ₹ per year, printed as a receipt */}
      {data.bill?.[selected] && (
        <Block title="The Invisible Bill" right={<span className="text-[10px] text-ink-3">₹ per year</span>}>
          <InvisibleBillReceipt
            bill={data.bill[selected]}
            subject={{ h3_id: selected, area: areaName(info.wardLabel), ward: info.ward,
                       population: info.population, reasons: combined?.reasons.filter((r) => !r.includes('STUB')) }}
          />
        </Block>
      )}

      {/* layer metrics */}
      {layer === 'transit' && (
        <TransitBlock data={data} selected={selected} time={time} />
      )}
      {layer === 'fiscal' && <FiscalBlock metrics={data.fiscal?.[selected]?.metrics} score={layerScore} />}
      {layer === 'dig' && <DigBlock metrics={data.dig?.[selected]?.metrics} score={layerScore} />}

      {/* machine learning: neighbourhood type (shown on every layer) */}
      {typCluster && data.typologies && (
        <Block title="Neighbourhood type · machine learning" accent="#B39BF5" right={<span className="font-mono text-[10px] text-ink-3">k-means, k = {data.typologies.model.k}</span>}>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: typeColor(typCluster.id) }} />
            <span className="text-[13px] font-semibold text-ink">{typCluster.name}</span>
            <span className="ml-auto rounded-[2px] border border-line px-1.5 py-px text-[9.5px] text-ink-3" title="Silhouette of this hexagon: how clearly it belongs to its group">
              {typ!.typicality >= 0.4 ? 'typical' : typ!.typicality >= 0.15 ? 'fairly typical' : 'borderline'}
            </span>
          </div>
          <p className="mt-1.5 text-[11.5px] leading-snug text-ink-2">{typCluster.description}</p>
          <p className="mt-1.5 text-[10px] leading-snug text-ink-3">
            One of {typCluster.hexes} hexagons in this group. Grouped by an unsupervised model on {data.typologies.model.features.length} transit
            features (silhouette {data.typologies.model.silhouette}); names come from fixed rules on each group's centre.
          </p>
        </Block>
      )}

      {/* AI: ward briefing, numbers verified against the ward's facts */}
      {briefing && data.briefings && (
        <Block title={`AI briefing · ${areaName(briefing.area)}`} accent="#B39BF5">
          <div className="flex flex-col gap-2">
            {briefing.briefing.map((p, i) => (
              <p key={i} className="text-[12px] leading-relaxed text-ink-2">{p}</p>
            ))}
          </div>
          <p className="mt-2 flex gap-1.5 rounded-[2px] border border-[#B39BF5]/30 bg-[#B39BF5]/[0.07] px-2 py-1.5 text-[10px] leading-snug text-[#C9B8FA]">
            <Sparkles size={11} className="mt-px shrink-0" />
            <span>AI-generated by Claude from this ward's facts on {data.briefings.generated}. Every number was checked against the data before publishing.</span>
          </p>
        </Block>
      )}

      {/* plain-English reason */}
      <Block title="The reason behind the score" accent={def.accent} emph={emphasis === 'reason'}>
        <div className="flex flex-col gap-2">
          {reasonParagraphs(data, layer, time, selected).map((p, i) => (
            <p key={i} className={`text-[12.5px] leading-relaxed ${i === 0 ? 'text-ink' : 'text-ink-2'}`}>{p}</p>
          ))}
        </div>
        <TeamReasons data={data} layer={layer} selected={selected} />
      </Block>

      <FeedbackBox h3={selected} ward={info.ward} layer={layer} time={time} />

      <div className="px-4 py-3">
        <button
          onClick={onOpenWhatIf}
          className="flex w-full items-center justify-between rounded-[3px] border border-accent/40 bg-accent/10 px-3 py-2 text-[11px] font-semibold tracking-[0.12em] text-accent hover:bg-accent/15 transition-colors"
        >
          WHAT IF WE FIXED THIS? <ArrowRight size={13} />
        </button>
      </div>
    </div>
  )
}

function TransitBlock({ data, selected, time }: { data: AppData; selected: string; time: TimeKey }) {
  const a = hexAccess(data.transit, selected, time)
  const m = data.transit?.[selected]?.metrics
  if (!a) return <Block title="People's time"><p className="text-[11px] text-ink-3">No transit data for this hexagon.</p></Block>
  const unreachable = a.sites.filter((s) => s.min == null).sort((x, y) => (y.fare0030 ?? 0) - (x.fare0030 ?? 0))
  const reachable = a.sites.filter((s) => s.min != null).sort((x, y) => (x.min ?? 0) - (y.min ?? 0))
  return (
    <Block title={`People's time · ${TIME_LABEL[time]} departure`} right={<span className="font-mono text-[10px] text-ink-3">team score {data.transit?.[selected]?.score ?? '—'}</span>}>
      <div className="grid grid-cols-4 gap-px overflow-hidden rounded-[3px] border border-line bg-line">
        <Metric k="Reachable" v={`${a.reachable}`} sub={`of ${a.total}`} />
        <Metric k="No transit" v={`${a.unreachable}`} sub="in 3 h" color={a.unreachable ? '#EF5350' : '#43C98B'} />
        <Metric k={`< ${GOOD_TRIP_MIN} min`} v={`${a.within60}`} sub="sites" color={CATEGORY_META[a.category].color} />
        <Metric k={a.unreachable ? 'Median*' : 'Median'} v={a.medianMin != null ? `${Math.round(a.medianMin)}` : '—'} sub={time === '1100' ? 'min' : `vs ${a.middayMedianMin != null ? Math.round(a.middayMedianMin) : '—'} midday`} />
      </div>
      {m && (m.early_ratio != null || m.late_ratio != null) && (
        <div className="mt-2 flex gap-3 text-[10.5px] text-ink-3 num">
          {m.early_ratio != null && <span>5am vs midday <span className="text-ink-2 font-mono">{m.early_ratio}×</span></span>}
          {m.late_ratio != null && <span>00:30 vs midday <span className="text-ink-2 font-mono">{m.late_ratio}×</span></span>}
          <span className="ml-auto">weighted, 4× cap</span>
        </div>
      )}
      {a.unreachable > 0 && a.reachable > 0 && (
        <p className="mt-1.5 text-[9.5px] leading-snug text-ink-3">* Median of the {a.reachable} reachable sites only. Stranded trips have no transit time, so they can't lower or raise it.</p>
      )}

      {unreachable.length > 0 && (
        <div className="mt-3">
          <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.12em] text-transit"><CircleSlash size={11} /> UNREACHABLE BY PUBLIC TRANSPORT ({unreachable.length})</div>
          <ul className="flex flex-col">
            {unreachable.map((s) => (
              <li key={s.name} className="flex items-center justify-between border-b border-line-soft py-1 text-[11.5px]">
                <span className="text-ink-2">{s.name}</span>
                {time === '0030' && s.fare0030 != null
                  ? <span className="font-mono text-[10.5px] text-ink-3 num">auto ₹{s.fare0030}</span>
                  : <span className="font-mono text-[10.5px] text-ink-3">—</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-3">
        <div className="mb-1 text-[10px] font-semibold tracking-[0.12em] text-good">REACHABLE ({reachable.length})</div>
        <ul className="flex flex-col">
          {reachable.map((s) => {
            const delta = s.min != null && s.midday != null ? s.min - s.midday : null
            return (
              <li key={s.name} className="flex items-center justify-between border-b border-line-soft py-1 text-[11.5px]">
                <span className="text-ink-2">{s.name}</span>
                <span className="font-mono text-[10.5px] num">
                  <span style={{ color: (s.min ?? 0) <= GOOD_TRIP_MIN ? '#E6EDF6' : '#E8C547' }}>{mins(s.min)}</span>
                  {time !== '1100' && delta != null && Math.abs(delta) >= 1 && (
                    <span className={delta > 0 ? 'text-transit/80' : 'text-good/80'}> {delta > 0 ? '+' : ''}{Math.round(delta)}</span>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </Block>
  )
}

function FiscalBlock({ metrics, score }: { metrics?: Record<string, unknown>; score: number | null }) {
  if (!metrics) return <Block title="Money"><p className="text-[11px] text-ink-3">No fiscal data for this hexagon.</p></Block>
  const n = (k: string) => (typeof metrics[k] === 'number' ? (metrics[k] as number) : null)
  return (
    <Block title="Money · fiscal health" right={<span className="font-mono text-[10px] text-ink-3">score {score ?? '—'}</span>}>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[3px] border border-line bg-line">
        <Metric k="Tax / lane-km" v={inr(n('tax_inr_per_lane_km'))} sub="per year" color="#F5B942" />
        <Metric k="vs median" v={n('tax_per_lane_km_vs_median') != null ? `${n('tax_per_lane_km_vs_median')}×` : '—'} sub="demo area" />
        <Metric k="Road lane-km" v={n('lane_km') != null ? String(n('lane_km')) : '—'} sub="to maintain" />
        <Metric k="Roads / tax" v={n('upkeep_to_tax_ratio') != null ? `${Math.round(n('upkeep_to_tax_ratio')! * 100)}%` : '—'} sub="upkeep share" />
      </div>
      <p className="mt-2 text-[9.5px] text-ink-3">
        {metrics.tax_calibrated ? 'Calibrated to ward collections. ' : 'Uncalibrated estimate. '}
        {typeof metrics.rates_status === 'string' ? `Rates: ${metrics.rates_status}.` : ''}
      </p>
    </Block>
  )
}

function DigBlock({ metrics, score }: { metrics?: Record<string, unknown>; score: number | null }) {
  if (!metrics) return <Block title="Disruption"><p className="text-[11px] text-ink-3">No dig-once data for this hexagon.</p></Block>
  const n = (k: string) => (typeof metrics[k] === 'number' ? (metrics[k] as number) : null)
  return (
    <Block title="Disruption · dig once" right={<span className="font-mono text-[10px] text-ink-3">score {score ?? '—'}</span>}>
      {Boolean(metrics.stub || metrics.simulated) && (
        <p className="mb-2 rounded-[2px] border border-warn/30 bg-warn/10 px-2 py-1 text-[10.5px] text-warn">
          {metrics.stub ? 'Placeholder numbers until the dig-once layer is delivered.' : 'Simulated permits.'}
        </p>
      )}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[3px] border border-line bg-line">
        <Metric k="Planned digs" v={n('planned_digs') != null ? String(n('planned_digs')) : '—'} />
        <Metric k="Clashing clusters" v={n('overlapping_clusters') != null ? String(n('overlapping_clusters')) : '—'} color="#F08A45" />
        <Metric k="Mergeable savings" v={inr(n('mergeable_savings_inr'))} />
        <Metric k="Closure days saved" v={n('closure_days_saved') != null ? String(n('closure_days_saved')) : '—'} />
      </div>
    </Block>
  )
}

function reasonParagraphs(data: AppData, layer: LayerId, time: TimeKey, h3: string): string[] {
  if (layer === 'types') {
    const t = data.typologies?.hexes[h3]
    const c = t ? data.typologies?.clusters.find((x) => x.id === t.cluster) : undefined
    if (!c) return ['This hexagon has no transit stop within walking distance, so the model did not type it.']
    const out = [`The model put this place in "${c.name}": ${c.description}`]
    if (c.distinguishing.length) out.push(`What sets this group apart: ${c.distinguishing.join(', ')}.`)
    else out.push('This is the most common pattern in the study area, so no single feature sets it apart.')
    if (c.money.mean_fiscal_score != null && c.money.hexes_with_fiscal_data >= 10)
      out.push(`Where fiscal data exists (${c.money.hexes_with_fiscal_data} hexagons), this group's average Money score is ${c.money.mean_fiscal_score}.`)
    return out
  }
  const info = data.hexIndex[h3]
  if (layer === 'transit') {
    const a = hexAccess(data.transit, h3, time)
    return a ? explainTransit(info, a, time) : ['There is no transit data for this hexagon.']
  }
  if (layer === 'fiscal') {
    const m = data.fiscal?.[h3]?.metrics as Record<string, number | boolean | undefined> | undefined
    const s = data.fiscal?.[h3]?.score
    if (!m) return ['There is no fiscal data for this hexagon.']
    const out: string[] = []
    const vs = typeof m.tax_per_lane_km_vs_median === 'number' ? m.tax_per_lane_km_vs_median : null
    const tax = typeof m.tax_inr_per_lane_km === 'number' ? m.tax_inr_per_lane_km : null
    if (tax != null) out.push(`This area raises about ${inr(tax)} a year in property tax for every lane-kilometre of road it needs${vs != null ? ` — ${vs}× the typical area in the three wards` : ''}.`)
    if (s != null) out.push(s >= 70
      ? 'That is among the weakest returns in the study area: its roads, drains and pipes are paid for by other neighbourhoods.'
      : s >= 40 ? 'It roughly pays its way, but has little margin.' : 'It is one of the areas that generates more than it costs to serve.')
    if (typeof m.informal_floor_share === 'number' && m.informal_floor_share > 0.1)
      out.push(`About ${Math.round(m.informal_floor_share * 100)}% of its floor space is informal housing, which pays little or no property tax.`)
    return out
  }
  if (layer === 'dig') {
    const m = data.dig?.[h3]?.metrics as Record<string, unknown> | undefined
    const r = data.dig?.[h3]?.reasons ?? []
    const out = r.length ? [r[0].replace(/^STUB:\s*/, '')] : ['No dig-once findings for this hexagon.']
    if (m?.stub) out.push('These are placeholder numbers until the dig-once layer is delivered. Do not quote them.')
    return out
  }
  const c = data.combined?.[h3]
  if (!c) return ['There is no Hidden Cost Score for this hexagon.']
  const parts = (['fiscal', 'dig', 'transit'] as const)
    .map((k) => ({ k, v: c.breakdown?.[k] ?? null, name: k === 'fiscal' ? 'money' : k === 'dig' ? 'disruption' : "people's time" }))
    .filter((p) => p.v != null).sort((a, b) => (b.v as number) - (a.v as number))
  const out: string[] = []
  if (parts.length) {
    const top = parts[0]
    out.push(`This area's hidden bill is driven mostly by ${top.name} (${top.v}/100)${parts[1] ? `, followed by ${parts[1].name} (${parts[1].v})` : ''}.`)
  }
  if (c.stub_layers?.length) out.push(`The ${c.stub_layers.map((s) => (s === 'dig' ? 'disruption' : s)).join(' and ')} part still uses placeholder data, so this total will change.`)
  return out
}

function TeamReasons({ data, layer, selected }: { data: AppData; layer: LayerId; selected: string }) {
  if (layer === 'types') return null
  const reasons = layer === 'combined' ? data.combined?.[selected]?.reasons : data[layer]?.[selected]?.reasons
  if (!reasons?.length) return null
  return (
    <div className="mt-3 border-t border-line-soft pt-2.5">
      <div className="mb-1.5 text-[9.5px] font-semibold tracking-[0.12em] text-ink-3">FROM THE {layer === 'combined' ? 'SCORE' : 'LAYER'} PIPELINE</div>
      <ul className="flex flex-col gap-1.5">
        {reasons.map((r, i) => {
          const m = r.match(EMOJI)
          const l = m ? layerDef(EMOJI_LAYER[m[1]] ?? layer) : layerDef(layer)
          const text = r.replace(EMOJI, '')
          return (
            <li key={i} className="flex gap-2 text-[11px] leading-snug text-ink-2">
              <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: l.accent }} />
              <span>{text.startsWith('STUB:') ? <><span className="font-semibold text-warn">PLACEHOLDER · </span>{text.slice(5).trim()}</> : text}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function bandFor(score: number | null | undefined) {
  if (score == null) return CATEGORY_META.nodata
  if (score >= 80) return { label: 'Severe', color: '#EF5350' }
  if (score >= 60) return { label: 'High', color: '#F08A45' }
  if (score >= 40) return { label: 'Moderate', color: '#E8C547' }
  return { label: 'Low', color: '#43C98B' }
}

function Block({ title, right, children, accent, emph }: { title: string; right?: ReactNode; children: ReactNode; accent?: string; emph?: boolean }) {
  return (
    <section className={`border-b border-line-soft px-4 py-3.5 transition-colors ${emph ? 'bg-transit/[0.06]' : ''}`}>
      <div className={`mb-2.5 flex items-baseline justify-between ${emph ? 'emph rounded-[2px] -mx-1 px-1' : ''}`}>
        <h3 className="eyebrow flex items-center gap-1.5" style={accent ? { color: accent } : undefined}>{title}</h3>
        {right}
      </div>
      {children}
    </section>
  )
}

function Metric({ k, v, sub, color }: { k: string; v: string; sub?: string; color?: string }) {
  return (
    <div className="bg-panel px-2 py-1.5">
      <div className="text-[9px] uppercase tracking-wide text-ink-3">{k}</div>
      <div className="mt-0.5 text-[16px] font-semibold leading-none num" style={{ color: color ?? '#E6EDF6' }}>{v}</div>
      {sub && <div className="mt-0.5 text-[9px] text-ink-3 num">{sub}</div>}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center px-8 py-16 text-center anim-fade-in">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-line text-ink-3"><MousePointerClick size={17} /></div>
      <div className="text-[11px] font-bold tracking-[0.18em] text-ink-2">WHY IS THIS RED?</div>
      <p className="mt-2 text-[12px] leading-relaxed text-ink-3">Click any hexagon on the map to see what drives its hidden cost, in plain English.</p>
    </div>
  )
}
