import { useMemo } from 'react'
import { ArrowRight, Eye, EyeOff, FlaskConical, Info } from 'lucide-react'
import type { AppData } from '../types'
import { TIME_LABEL } from '../types'
import { INTERVENTIONS, interventionById } from '../simulation/interventions'
import type { Scope, SimulationResult } from '../simulation/simulate'
import { wardFixList } from '../simulation/fixList'
import { CATEGORY_META, accessFromSites, type HexAccess } from '../transit/accessibility'
import { areaName, inr, mins, pct, shortH3, siteShort } from '../format'

export interface WhatIfSettings {
  interventionId: string
  param: number
  scope: Scope
  preview: boolean
}

interface Props {
  data: AppData
  selected: string | null
  settings: WhatIfSettings
  result: SimulationResult | null
  emphasis: string | null
  onSelect: (h3: string) => void
  onSettings: (s: Partial<WhatIfSettings>) => void
}

export function WhatIfPanel({ data, selected, settings, result, emphasis, onSelect, onSettings }: Props) {
  const iv = interventionById(settings.interventionId)
  const options = useMemo(() => {
    if (!data.transit) return []
    return Object.keys(data.transit)
      .map((h) => ({ h, a: accessFromSites(data.transit![h].metrics.sites, '0030', data.transit![h].metrics.stops_within_walk), info: data.hexIndex[h] }))
      .filter((x) => x.info && x.a && !x.a.unserved)
      .sort((x, y) => (y.a!.unreachable - x.a!.unreachable) || (x.a!.within60 - y.a!.within60))
  }, [data])

  const ward = selected ? data.hexIndex[selected]?.ward : undefined
  const fix = useMemo(() => (ward ? wardFixList(data, ward, iv, settings.param) : null), [data, ward, iv, settings.param])

  if (!data.transit) {
    return <div className="p-6 text-[12px] text-ink-3">The transit output is needed for the What-If simulation.</div>
  }

  return (
    <div className="anim-fade-up flex flex-col">
      <div className="px-4 pt-4 pb-3 border-b border-line-soft">
        <h2 className="text-[11px] font-bold tracking-[0.18em] text-accent">WHAT IF WE FIXED THIS?</h2>
        <p className="mt-1 text-[11.5px] leading-snug text-ink-3">Test a transit intervention on the real travel times and compare before and after.</p>
      </div>

      <Group label="Neighbourhood">
        <select
          value={selected ?? ''}
          onChange={(e) => onSelect(e.target.value)}
          className="w-full rounded-[3px] border border-line bg-bg px-2 py-1.5 text-[12px] text-ink outline-none focus:border-accent"
        >
          {!selected && <option value="">Select a hexagon…</option>}
          {options.map(({ h, a, info }) => (
            <option key={h} value={h}>
              {a!.unreachable} stranded @00:30 · {info.ward} {areaName(info.wardLabel)}{info.nearest && info.nearest.km < 2.5 ? ` · near ${siteShort(info.nearest.name)}` : ''} · {shortH3(h)}
            </option>
          ))}
        </select>
        <p className="mt-1 text-[10px] text-ink-3">Sorted by night-shift sites unreachable. Or click a hexagon on the map.</p>
      </Group>

      {fix && (
        <Group label={`Fix-list · ${areaName(data.hexIndex[selected!]?.wardLabel ?? '')}`}>
          <p className="mb-2 text-[10.5px] leading-snug text-ink-3">
            Where "{iv.short}" would reconnect the most job sites in this ward ({fix.placesHelped} places gain something).
            Hypothetical: the same rule as below, applied to each place; ties go to more residents, then shorter trips.
          </p>
          {fix.entries.length === 0 ? (
            <p className="text-[11px] text-ink-3">This intervention reconnects nothing here.</p>
          ) : (
            <ol className="flex flex-col">
              {fix.entries.map((e, i) => {
                return (
                  <li key={e.h3}>
                    <button
                      onClick={() => onSelect(e.h3)}
                      className={`flex w-full items-center gap-2 border-b border-line-soft py-1.5 text-left text-[11.5px] transition-colors hover:bg-panel-2 ${e.h3 === selected ? 'bg-panel-2' : ''}`}
                    >
                      <span className="w-4 font-mono text-[10px] text-ink-3">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-ink-2" title={e.h3}>{e.place}</span>
                      {e.avgNewMin != null && <span className="font-mono text-[10px] text-ink-3 num">~{Math.round(e.avgNewMin)}m</span>}
                      <span className="font-mono text-[10.5px] text-transit num">{e.strandedBefore} stranded</span>
                      <span className="w-14 text-right font-mono text-[11px] font-semibold text-good num">+{e.gained} sites</span>
                    </button>
                  </li>
                )
              })}
            </ol>
          )}
          <p className="mt-2 text-[10.5px] text-ink-2 num">
            Applied across the whole ward: unreachable trips <span className="font-mono text-transit">{fix.wardStrandedBefore.toLocaleString('en-IN')}</span> →{' '}
            <span className="font-mono text-good">{fix.wardStrandedAfter.toLocaleString('en-IN')}</span>
            <span className="text-ink-3"> of {fix.wardTrips.toLocaleString('en-IN')}</span>
          </p>
          {iv.id === 'night-bus' && (
            <p className="mt-1 text-[10px] leading-snug text-ink-3">
              This rule reconnects any trip that works at midday, so its gains are an upper bound; compare with "Longer hours" or "Better transfers".
            </p>
          )}
        </Group>
      )}

      <Group label="Intervention">
        <div className="grid grid-cols-2 gap-1.5">
          {INTERVENTIONS.map((x) => (
            <button
              key={x.id}
              onClick={() => onSettings({ interventionId: x.id, param: x.param.default })}
              className={`rounded-[3px] border px-2 py-1.5 text-left transition-colors ${x.id === iv.id ? 'border-accent/60 bg-accent/10' : 'border-line hover:border-ink-3'}`}
            >
              <div className={`text-[11.5px] font-semibold leading-tight ${x.id === iv.id ? 'text-ink' : 'text-ink-2'}`}>{x.name}</div>
              <div className="mt-0.5 font-mono text-[9.5px] text-ink-3">targets {TIME_LABEL[x.time]}</div>
            </button>
          ))}
        </div>
        <div className="mt-2.5">
          <div className="mb-1 text-[10px] text-ink-3">{iv.param.label}</div>
          <div className="flex rounded-[3px] border border-line bg-bg p-0.5">
            {iv.param.options.map((o) => (
              <button
                key={o.value}
                onClick={() => onSettings({ param: o.value })}
                className={`flex-1 rounded-[2px] py-1 text-[11px] transition-colors ${o.value === settings.param ? 'bg-panel-2 text-ink font-semibold' : 'text-ink-3 hover:text-ink-2'}`}
              >{o.label}</button>
            ))}
          </div>
        </div>
        <div className="mt-2.5 flex items-center gap-2">
          <div className="flex flex-1 rounded-[3px] border border-line bg-bg p-0.5">
            {([['hex', 'This hex'], ['ward', 'Whole ward'], ['all', 'All 3 wards']] as [Scope, string][]).map(([v, l]) => (
              <button
                key={v}
                onClick={() => onSettings({ scope: v })}
                className={`flex-1 rounded-[2px] py-1 text-[10.5px] transition-colors ${v === settings.scope ? 'bg-panel-2 text-ink font-semibold' : 'text-ink-3 hover:text-ink-2'}`}
              >{l}</button>
            ))}
          </div>
          <button
            onClick={() => onSettings({ preview: !settings.preview })}
            title="Preview the simulation on the map"
            className={`flex items-center gap-1 rounded-[3px] border px-2 py-1.5 text-[10px] font-semibold tracking-wider transition-colors ${settings.preview ? 'border-accent/60 text-accent bg-accent/10' : 'border-line text-ink-3'}`}
          >
            {settings.preview ? <Eye size={11} /> : <EyeOff size={11} />} MAP
          </button>
        </div>
      </Group>

      {!result ? (
        <div className="px-4 py-6 text-[12px] text-ink-3">Select a neighbourhood to run the simulation.</div>
      ) : (
        <>
          <div className={`grid grid-cols-[1fr_auto_1fr] items-stretch gap-2 px-4 py-3.5 border-b border-line-soft ${emphasis === 'whatif' ? 'bg-accent/[0.04]' : ''}`}>
            <Column title="Current situation" a={result.before} time={TIME_LABEL[result.time]} />
            <div className="flex items-center text-ink-3"><ArrowRight size={14} /></div>
            <Column title="Simulated situation" a={result.after} time={TIME_LABEL[result.time]} sim />
          </div>

          <div className={`px-4 py-3.5 border-b border-line-soft ${emphasis === 'whatif' ? 'emph rounded-[2px] mx-2 my-1' : ''}`}>
            <div className="eyebrow !text-[9px] mb-2">Estimated improvement</div>
            <Improvement result={result} />
          </div>

          <div className="px-4 py-3.5">
            <div className="flex items-center gap-1.5 text-[9.5px] font-bold tracking-[0.14em] text-warn">
              <FlaskConical size={11} /> DEMONSTRATION MODEL — NOT A TIMETABLE SIMULATION
            </div>
            <ul className="mt-2 flex flex-col gap-1">
              {iv.assumptions(settings.param).map((s, i) => (
                <li key={i} className="flex gap-1.5 text-[10.5px] leading-snug text-ink-3"><Info size={10} className="mt-[3px] shrink-0" />{s}</li>
              ))}
            </ul>
            <p className="mt-2 text-[10px] leading-snug text-ink-3">Applied to the real per-site travel times in layer_transit.json. Not a claim about actual BEST, rail or metro schedules.</p>
          </div>
        </>
      )}
    </div>
  )
}

function Column({ title, a, time, sim }: { title: string; a: HexAccess; time: string; sim?: boolean }) {
  const cat = CATEGORY_META[a.category]
  return (
    <div className={`rounded-[3px] border px-2.5 py-2 ${sim ? 'border-accent/40 bg-accent/[0.05]' : 'border-line bg-panel-2'}`}>
      <div className={`text-[9px] font-bold tracking-[0.14em] ${sim ? 'text-accent' : 'text-ink-3'}`}>{title.toUpperCase()}</div>
      <div className="font-mono text-[9.5px] text-ink-3">{time} departure</div>
      <dl className="mt-2 flex flex-col gap-1 text-[11px]">
        <Pair k="Reachable" v={`${a.reachable} / ${a.total}`} />
        <Pair k="Unreachable" v={String(a.unreachable)} color={a.unreachable ? '#EF5350' : '#43C98B'} />
        <Pair k="< 60 min" v={String(a.within60)} />
        <Pair k="Median" v={mins(a.medianMin)} />
      </dl>
      <div className="mt-2 flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-[1px]" style={{ background: cat.color }} />
        <span className="text-[10.5px] font-semibold" style={{ color: cat.color }}>{cat.label} access</span>
      </div>
    </div>
  )
}

const Pair = ({ k, v, color }: { k: string; v: string; color?: string }) => (
  <div className="flex justify-between"><dt className="text-ink-3">{k}</dt><dd className="font-mono num" style={{ color: color ?? '#E6EDF6' }}>{v}</dd></div>
)

function Improvement({ result }: { result: SimulationResult }) {
  const gained = result.after.reachable - result.before.reachable
  const fast = result.after.within60 - result.before.within60
  const stranded = result.after.unreachable - result.before.unreachable
  const newly = result.after.sites.filter((s) => s.min != null && result.before.sites.find((b) => b.name === s.name)?.min == null)
  const scopeLabel = result.hexes.length === 1 ? 'this hexagon' : `${result.hexes.length} hexagons`
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-[3px] border border-line bg-line">
        <Big v={`${gained >= 0 ? '+' : ''}${gained}`} k="sites reachable" good={gained > 0} />
        <Big v={`${fast >= 0 ? '+' : ''}${fast}`} k="within 60 min" good={fast > 0} />
        <Big v={`${stranded > 0 ? '+' : ''}${stranded}`} k="sites stranded" good={stranded < 0} />
      </div>
      {newly.length > 0 && (
        <p className="text-[11px] leading-snug text-ink-2">
          Newly reachable: {newly.slice(0, 5).map((s) => siteShort(s.name)).join(', ')}{newly.length > 5 ? ` and ${newly.length - 5} more` : ''}.
        </p>
      )}
      {result.time === '0030' && result.autoFaresAvoided > 0 && (
        <p className="text-[11px] text-ink-2">Auto fares no longer forced: <span className="font-mono text-good">{inr(result.autoFaresAvoided)}</span> <span className="text-ink-3">(one night trip to each newly reached site, across {scopeLabel})</span></p>
      )}
      <p className="text-[11px] text-ink-2 num">
        Unreachable trips in {scopeLabel}: <span className="font-mono text-transit">{result.scopeTripsBefore.unreachable}</span> → <span className="font-mono text-good">{result.scopeTripsAfter.unreachable}</span>
        <span className="text-ink-3"> · all wards {pct(result.networkUnreachablePctBefore, 1)} → {pct(result.networkUnreachablePctAfter, 1)}</span>
      </p>
    </div>
  )
}

const Big = ({ v, k, good }: { v: string; k: string; good: boolean }) => (
  <div className="bg-panel px-2 py-2">
    <div className="text-[18px] font-semibold leading-none num" style={{ color: good ? '#43C98B' : '#A3B1C4' }}>{v}</div>
    <div className="mt-1 text-[9.5px] text-ink-3">{k}</div>
  </div>
)

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="px-4 py-3 border-b border-line-soft">
      <div className="eyebrow !text-[9px] mb-1.5">{label}</div>
      {children}
    </div>
  )
}
