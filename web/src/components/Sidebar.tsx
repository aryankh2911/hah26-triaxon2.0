import { AlertTriangle, Banknote, Bus, Clock3, Construction, Database, Footprints, Layers, Sparkles, TrainFront, TramFront } from 'lucide-react'
import type { AppData, DataStatus, LayerId, TimeKey } from '../types'
import { TIMES, TIME_LABEL } from '../types'
import { LAYERS } from '../layers/layers'
import type { NetworkStats } from '../transit/accessibility'
import { areaName, pctShare } from '../format'

const ICONS: Record<LayerId, typeof Layers> = { combined: Layers, fiscal: Banknote, dig: Construction, transit: Clock3, types: Sparkles }

interface Props {
  data: AppData
  layer: LayerId
  time: TimeKey
  stats: Record<TimeKey, NetworkStats | null>
  emphasis: string | null
  onLayer: (l: LayerId) => void
  onTime: (t: TimeKey) => void
  /** replaces the transit summary (dig-once mode) */
  slot?: React.ReactNode
}

export function Sidebar({ data, layer, time, stats, emphasis, onLayer, onTime, slot }: Props) {
  const status = Object.fromEntries(data.status.map((s) => [s.key, s])) as Record<string, DataStatus>
  return (
    <aside className="w-[272px] shrink-0 border-r border-line bg-panel flex flex-col min-h-0">
      <div className="overflow-y-auto scroll-thin flex-1 min-h-0">
        <Section title="Visualisation layer">
          <div className="flex flex-col gap-1">
            {LAYERS.map((l, i) => {
              const Icon = ICONS[l.id]
              const active = l.id === layer
              const st = status[l.id === 'combined' ? 'combined' : l.id === 'types' ? 'typologies' : l.id]
              return (
                <button
                  key={l.id}
                  onClick={() => onLayer(l.id)}
                  className={`group relative flex items-start gap-3 rounded-[3px] border px-3 py-2.5 text-left transition-colors ${
                    active ? 'border-line bg-panel-2' : 'border-transparent hover:bg-panel-2/60'}`}
                >
                  <span className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full transition-opacity" style={{ background: l.accent, opacity: active ? 1 : 0 }} />
                  <Icon size={15} className="mt-0.5 shrink-0" style={{ color: active ? l.accent : '#6B7A8F' }} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-[9.5px] text-ink-3">{i + 1}</span>
                      <span className={`whitespace-nowrap text-[12px] font-semibold tracking-[0.03em] uppercase ${active ? 'text-ink' : 'text-ink-2'}`}>{l.name}</span>
                      {st && !st.ok && <span className="ml-auto text-[9px] text-ink-3">NO DATA</span>}
                      {st?.ok && st.stub && <span className="ml-auto rounded-sm bg-warn/10 px-1 text-[9px] font-semibold tracking-wider text-warn">STUB</span>}
                      {l.id === 'dig' && st?.ok && !st.stub && <span className="ml-auto rounded-sm border border-kerb/50 px-1 text-[9px] font-bold tracking-wider text-kerb">DIG ONCE</span>}
                    </span>
                    <span className="block text-[11px] leading-snug text-ink-3 mt-0.5">{l.tagline}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </Section>

        {slot}
        {!slot && <Section title="Departure time" hint={layer !== 'transit' ? "Applies to People's time" : undefined}>
          <div className={`grid grid-cols-3 rounded-[3px] border border-line bg-bg p-0.5 ${layer !== 'transit' ? 'opacity-60' : ''}`}>
            {TIMES.map((t) => (
              <button
                key={t}
                onClick={() => onTime(t)}
                className={`rounded-[2px] py-1.5 font-mono text-[12px] transition-colors ${
                  t === time ? (t === '0030' ? 'bg-transit text-bg font-semibold' : 'bg-accent text-bg font-semibold') : 'text-ink-2 hover:text-ink'}`}
              >
                {TIME_LABEL[t]}
              </button>
            ))}
          </div>
          <div className="mt-1.5 grid grid-cols-3 text-center text-[9.5px] text-ink-3">
            <span>early shift</span><span>midday</span><span>night shift</span>
          </div>
        </Section>}

        {!slot && <TransitSummary data={data} time={time} stats={stats} emphasis={emphasis} />}

        <Section title="Data feeds">
          <ul className="flex flex-col gap-1.5">
            {data.status.map((s) => (
              <li key={s.key} className="flex items-center gap-2 text-[11px]">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${!s.ok ? 'bg-ink-3' : s.stub ? 'bg-warn' : 'bg-good'}`} />
                <span className={s.ok ? 'text-ink-2' : 'text-ink-3 line-through'}>{s.label}</span>
                <span className="ml-auto font-mono text-[9.5px] text-ink-3">
                  {!s.ok ? (s.optional ? 'not loaded' : 'missing') : s.stub ? 'stub' : s.simulated ? 'simulated' : 'live'}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <div className="eyebrow !text-[9px] mb-1.5">Modelled transit network</div>
            <ul className="flex flex-col gap-1 text-[11px] text-ink-2">
              <li className="flex items-center gap-2"><TrainFront size={11} className="text-ink-3" />Suburban rail: Western, Central, Harbour</li>
              <li className="flex items-center gap-2"><TramFront size={11} className="text-ink-3" />Metro 1, 2A, 2B, 3, 7, 9</li>
              <li className="flex items-center gap-2"><Bus size={11} className="text-ink-3" />BEST · NMMT · TMT · KDMT buses</li>
              <li className="flex items-center gap-2"><Footprints size={11} className="text-ink-3" />Walk up to 1.2 km to and from stops</li>
            </ul>
            <p className="mt-1.5 text-[10px] leading-snug text-ink-3">Same network for every hexagon. Metro 2A/2B/7/9 frequencies between first and last train are estimates.</p>
          </div>
          <p className="mt-2 flex gap-1.5 text-[10px] leading-snug text-ink-3">
            <Database size={11} className="mt-px shrink-0" />
            Read-only from data/out. Community GTFS timetables, connection-scan routing.
          </p>
        </Section>
      </div>
    </aside>
  )
}

function TransitSummary({ data, time, stats, emphasis }: { data: AppData; time: TimeKey; stats: Record<TimeKey, NetworkStats | null>; emphasis: string | null }) {
  const s = stats[time]
  if (!s) {
    return (
      <Section title="Transit intelligence">
        <p className="text-[11px] text-ink-3 flex gap-1.5"><AlertTriangle size={12} /> Transit output not available.</p>
      </Section>
    )
  }
  const worstInfo = s.worst ? data.hexIndex[s.worst.h3] : undefined
  const maxPct = Math.max(...TIMES.map((t) => stats[t]?.unreachablePct ?? 0), 1)
  return (
    <Section title="Transit intelligence" hint={`${TIME_LABEL[time]} departure`}>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[3px] border border-line bg-line">
        <Stat label="Hexes analysed" value={String(s.hexes)} sub={s.unservedHexes ? `+${s.unservedHexes} with no stop nearby` : undefined} />
        <Stat label="Job sites" value={String(s.sites)} />
        <Stat
          label="Unreachable trips"
          value={pctShare(s.unreachablePct)}
          sub={`${s.unreachableTrips.toLocaleString('en-IN')} of ${s.trips.toLocaleString('en-IN')} in 3 h`}
          tone={s.unreachablePct > 0 ? 'bad' : 'good'}
          emph={emphasis === 'unreachable'}
        />
        <Stat
          label={s.unreachableTrips ? 'Median trip*' : 'Median trip'}
          value={s.medianOfMedians != null ? `${Math.round(s.medianOfMedians)}m` : '—'}
          sub={s.unreachableTrips ? 'reachable trips only' : s.middayMedianOfMedians != null && time !== '1100' ? `vs ${Math.round(s.middayMedianOfMedians)}m at 11:00` : 'baseline'}
        />
      </div>

      <div className={`mt-2 rounded-[3px] border border-line bg-panel-2 px-3 py-2 ${emphasis === 'worst' ? 'emph' : ''}`}>
        <div className="eyebrow !text-[9px]">Worst-affected area</div>
        {s.worst && worstInfo ? (
          <>
            <div className="mt-1 text-[12.5px] font-semibold text-ink">{areaName(worstInfo.wardLabel)} <span className="font-mono text-[10px] text-ink-3">{worstInfo.ward}</span></div>
            <div className="text-[11px] text-ink-2 num">
              {s.worst.access.unreachable > 0
                ? <><span className="text-transit font-semibold">{s.worst.access.unreachable} / {s.worst.access.total}</span> job sites unreachable</>
                : <>{s.worst.access.within60} / {s.worst.access.total} sites within 60 min</>}
              {s.worstTies.length > 1 && <span className="text-ink-3"> · {s.worstTies.length} hexes tied</span>}
            </div>
          </>
        ) : <div className="text-[11px] text-ink-3">—</div>}
      </div>

      <div className="mt-3">
        <div className="eyebrow !text-[9px] mb-1.5">Unreachable trips by departure</div>
        {TIMES.map((t) => {
          const v = stats[t]?.unreachablePct ?? 0
          return (
            <div key={t} className={`flex items-center gap-2 py-0.5 ${t === time ? '' : 'opacity-60'}`}>
              <span className="w-10 font-mono text-[10.5px] text-ink-2">{TIME_LABEL[t]}</span>
              <div className="h-1.5 flex-1 rounded-full bg-bg overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(v > 0 ? 3 : 0, (v / maxPct) * 100)}%`, background: v > 0 ? '#EF5350' : '#43C98B' }} />
              </div>
              <span className="w-9 text-right font-mono text-[10.5px] num" style={{ color: v > 0 ? '#EF5350' : '#43C98B' }}>{pctShare(v)}</span>
            </div>
          )
        })}
      </div>
    </Section>
  )
}

function Stat({ label, value, sub, tone, emph }: { label: string; value: string; sub?: string; tone?: 'bad' | 'good'; emph?: boolean }) {
  const color = tone === 'bad' ? 'text-transit' : tone === 'good' ? 'text-good' : 'text-ink'
  return (
    <div className={`bg-panel px-2.5 py-2 transition-colors ${emph ? 'emph bg-transit/10' : ''}`}>
      <div className="text-[9.5px] text-ink-3 tracking-wide uppercase">{label}</div>
      <div className={`mt-0.5 text-[19px] font-semibold leading-none num ${color}`}>{value}</div>
      {sub && <div className="mt-1 text-[9.5px] text-ink-3 num leading-tight">{sub}</div>}
    </div>
  )
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-line-soft px-4 py-3.5">
      <div className="mb-2.5 flex items-baseline justify-between">
        <h2 className="eyebrow">{title}</h2>
        {hint && <span className="text-[9.5px] text-ink-3">{hint}</span>}
      </div>
      {children}
    </section>
  )
}
