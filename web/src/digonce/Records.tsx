// "On record": the public records behind the dig-once layer, ward by ward, and an honest split of
// what is real, what is simulated and what is missing. Everything here comes from records.json
// (pipelines/digonce/real_signals.py), which cites each source.
import { useMemo, useState } from 'react'
import { ExternalLink, MapPin } from 'lucide-react'
import type { DigWorld, LngLat } from './data'
import { fmtDateY, num } from './data'
import { TENDER } from './DigMapLayers'

const LABEL: Record<string, string> = {
  'K/E': 'Andheri E', 'H/E': 'Bandra E', L: 'Kurla', 'M/E': 'Govandi', S: 'Bhandup', T: 'Mulund',
  'P/N': 'Malad', 'R/S': 'Kandivali', 'R/C': 'Borivali',
}
const ORDER = ['K/E', 'H/E', 'L', 'M/E', 'S', 'T', 'P/N', 'R/S', 'R/C']
const SCORED = new Set(['K/E', 'H/E', 'L'])

export function RecordsPanel({ w, onShow }: { w: DigWorld; onShow: (paths: LngLat[][]) => void }) {
  const [ward, setWard] = useState('M/E')
  const rec = w.records?.[ward]
  const placed = useMemo(() => w.tenders.filter((t) => t.ward === ward), [w, ward])
  const stats = useMemo(() => {
    const all = Object.values(w.records ?? {}).flatMap((r) => r.roads)
    return { named: all.length, located: all.filter((r) => r.status.startsWith('located')).length, tenders: new Set(all.map((r) => r.tender)).size }
  }, [w])
  if (!w.records) return <p className="p-4 text-[12px] text-ink-3">records.json is missing. Run pipelines/digonce/real_signals.py, then npm run sync-data.</p>

  const roads = rec?.roads ?? []
  const located = roads.filter((r) => r.status.startsWith('located'))
  const notLocated = roads.length - located.length
  const show = (osm: string | null) => {
    const paths = placed.filter((t) => t.osm_name === osm).flatMap((t) => t.paths)
    if (paths.length) onShow(paths)
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <div>
        <div className="eyebrow">On record</div>
        <p className="mt-1 text-[12.5px] leading-snug text-ink-2">
          BMC doesn't publish utility permits for any ward. It does publish <b className="text-ink">road-works tenders</b> that name, ward by ward, the roads it pays to rebuild in concrete:{' '}
          <b className="text-ink">{num(stats.named)} roads</b> in {stats.tenders} tenders, <b className="text-ink">{stats.located}</b> placed on the map so far.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-1.5 text-[10.5px] leading-snug">
        <Chip tone="good" title="Real">BMC tenders · OSM roads, pipes, Metro, schools · flood spots from news · live air quality</Chip>
        <Chip tone="warn" title="Simulated">Utility permits in K/E, H/E, L, by a fixed rule on real roads (scores come from these)</Chip>
        <Chip tone="mute" title="No data">Scores in the six new wards: shown grey, never as zero</Chip>
      </div>

      <div className="flex flex-wrap gap-1">
        {ORDER.map((c) => (
          <button key={c} onClick={() => setWard(c)}
            className={`rounded-sm border px-2 py-1 text-[10.5px] transition-colors ${ward === c ? 'border-ink-3 bg-ink/10 text-ink' : 'border-line text-ink-3 hover:text-ink-2'}`}>
            <b>{c}</b> <span className="opacity-70">{LABEL[c]}</span>
          </button>
        ))}
      </div>

      <div className="rounded-[3px] border border-line bg-bg/40 p-3">
        <div className="flex items-baseline gap-2">
          <span className="text-[14px] font-semibold text-ink">{ward} · {LABEL[ward]}</span>
          <span className="ml-auto text-[10px] text-ink-3">{SCORED.has(ward) ? 'scored from simulated permits' : 'no score: permits not public'}</span>
        </div>
        {rec && Object.keys(rec.tenders).length > 0 ? (
          <>
            <div className="mt-2 flex flex-col gap-1">
              {Object.entries(rec.tenders).map(([id, t]) => (
                <a key={id} href={t.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-[11px] text-ink-2 hover:text-ink">
                  <span className="h-[3px] w-4" style={{ background: `repeating-linear-gradient(90deg,${TENDER} 0 4px,transparent 4px 6px)` }} />
                  Tender <b>{id}</b> · {fmtDateY(t.date)} <ExternalLink size={10} className="opacity-60" />
                </a>
              ))}
            </div>
            <div className="mt-2 text-[11.5px] text-ink-2">
              <b className="text-ink">{roads.length}</b> roads named · <b className="text-ink">{located.length}</b> placed on OpenStreetMap · {notLocated} not located
              <span className="text-ink-3"> (local lanes OSM doesn't name; never guessed)</span>
            </div>
            <ul className="mt-2 flex max-h-[260px] flex-col gap-0.5 overflow-y-auto pr-1 scroll-thin">
              {[...located, ...roads.filter((r) => !r.status.startsWith('located'))].map((r, i) => {
                const ok = r.status.startsWith('located')
                return (
                  <li key={i} className="flex items-start gap-2 text-[11px] leading-snug">
                    <span className={`mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full ${ok ? '' : 'bg-ink-3/40'}`} style={ok ? { background: TENDER } : undefined} />
                    <span className={ok ? 'text-ink-2' : 'text-ink-3'}>{r.road}{ok && r.length_m ? <span className="text-ink-3"> · {num(r.length_m)} m</span> : null}</span>
                    {ok && <button onClick={() => show(r.osm_name)} className="ml-auto shrink-0 text-ink-3 hover:text-ink" title="Show on map"><MapPin size={12} /></button>}
                  </li>
                )
              })}
            </ul>
          </>
        ) : (
          <p className="mt-2 text-[11.5px] text-ink-3">No BMC road-works tender with a road list was found for this ward yet. It stays "no data" rather than zero.</p>
        )}
      </div>

      {rec && rec.flood_spots.length > 0 && (
        <div>
          <div className="eyebrow !text-[9px]">Reported waterlogging</div>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {rec.flood_spots.map((f) => (
              <li key={f.name} className="text-[11px] leading-snug text-ink-2">
                <button onClick={() => onShow([[f.lnglat, [f.lnglat[0] + 0.0004, f.lnglat[1] + 0.0004]]])} className="font-semibold text-flood hover:underline">{f.name}</button>
                <span className="text-ink-3"> · {f.note} </span>
                <a href={f.source} target="_blank" rel="noreferrer" className="text-ink-3 hover:text-ink"><ExternalLink size={10} className="inline" /></a>
                <div className="text-[10px] text-ink-3">{f.precision}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-[10px] leading-snug text-ink-3">Tender lists are public BMC documents (2022–2024); a road in a tender was due to be dug up and rebuilt. Matches to OSM street names are exact or near-exact, inside the same ward.</p>
    </div>
  )
}

function Chip({ tone, title, children }: { tone: 'good' | 'warn' | 'mute'; title: string; children: React.ReactNode }) {
  const c = tone === 'good' ? 'border-good/40 text-good' : tone === 'warn' ? 'border-warn/40 text-warn' : 'border-line text-ink-3'
  return (
    <div className={`rounded-[3px] border ${c.split(' ')[0]} bg-bg/40 p-2`}>
      <div className={`text-[9px] font-bold uppercase tracking-[0.14em] ${c.split(' ')[1]}`}>{title}</div>
      <div className="mt-0.5 text-ink-2">{children}</div>
    </div>
  )
}
