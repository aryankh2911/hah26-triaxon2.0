import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowLeftRight, Ban, Box, CircleAlert, Droplets, GraduationCap, Info, Layers3, Merge, Plus } from 'lucide-react'
import { fmtDate, fmtDateY, inr, num, SHORT_AGENCY } from './data'
import type { AgencyId, Cluster, DigWorld, Permit, Road } from './data'
import { checkPermit, notice } from './logic'
import type { Finding, Lang, Verdict } from './logic'

const Eyebrow = ({ children }: { children: React.ReactNode }) => <h3 className="eyebrow !text-[9.5px] mb-2">{children}</h3>
const Dots = ({ w, agencies }: { w: DigWorld; agencies: AgencyId[] }) => (
  <span className="inline-flex gap-[3px] align-middle" aria-hidden="true">
    {agencies.map((a) => <i key={a} className="block h-2 w-2 rounded-full" style={{ background: w.summary.agencies[a].color }} />)}
  </span>
)

// ------------------------------------------------------------------------------------- clashes
export function ClashesPanel({ w, merged, onSelect }: { w: DigWorld; merged: Set<string>; onSelect: (id: string) => void }) {
  const total = w.clusters.reduce((s, c) => s + c.savings_inr, 0)
  const done = w.clusters.filter((c) => merged.has(c.id)).reduce((s, c) => s + c.savings_inr, 0)
  return (
    <div className="px-4 py-4 anim-fade-up">
      <div className="text-[22px] font-bold leading-tight text-ink">Roads dug again and again</div>
      <p className="mt-1 text-[12px] leading-snug text-ink-2">
        {w.clusters.length} stretches where two or more agencies cut the same road within 90 days.{' '}
        {done > 0 ? <span className="text-paint">{inr(done)} of {inr(total)} recovered by merging.</span> : 'Pick one to print its bill.'}
      </p>
      <ul className="mt-3 flex flex-col">
        {w.clusters.map((c) => (
          <li key={c.id}>
            <button onClick={() => onSelect(c.id)} className="group grid w-full grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 border-b border-line-soft py-2.5 text-left hover:bg-panel-2/60">
              <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                {c.roads[0]}
                {c.redig_new_road && <span className="flex items-center gap-1 text-[9.5px] font-bold tracking-[0.1em] text-kerb"><i className="block h-1.5 w-3.5" style={{ background: 'repeating-linear-gradient(-45deg,#F5C400 0 3px,#080B12 3px 6px)' }} />NEW ROAD</span>}
              </span>
              <span className={`row-span-2 self-center text-right text-[17px] font-bold num ${merged.has(c.id) ? 'text-paint' : 'text-dig'}`}>{inr(c.savings_inr)}</span>
              <span className="flex items-center gap-1.5 text-[11px] text-ink-3"><Dots w={w} agencies={c.agencies} />{c.members.length} digs in {c.span_days + 1} days · {c.wards.join(', ')}{merged.has(c.id) ? ' · merged' : ''}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Receipt({ w, c, merged, onMerge, onBack, onDesk, onLab }: {
  w: DigWorld; c: Cluster; merged: boolean; onMerge: () => void; onBack: () => void; onDesk: () => void; onLab: () => void
}) {
  const [lang, setLang] = useState<Lang | null>(null)
  const ms = c.members.map((id) => w.byId.get(id)!).sort((a, b) => a.start.localeCompare(b.start))
  const paid = ms.reduce((s, p) => s + p.reinstate_inr, 0)
  const days = ms.reduce((s, p) => s + p.duration_d, 0)
  const shopDays = ms.reduce((s, p) => s + p.shop_days, 0)
  const n = notice(lang ?? 'en', c, merged)
  const ducts = c.spare_ducts
  return (
    <div className="px-4 py-4">
      <button onClick={onBack} className="mb-3 text-[10.5px] font-semibold tracking-[0.12em] text-ink-3 hover:text-ink">← ALL CLASHES</button>
      <div key={c.id} className="receipt relative" aria-label="The invisible bill">
        <div className="border-b border-dashed border-[#8b8f8c] pb-2 text-center">
          <div className="text-[15px] font-bold tracking-[0.14em]">THE INVISIBLE BILL</div>
          <div className="text-[11px]">{c.roads[0].toUpperCase()} · {c.wards.join('/')} WARD</div>
          <div className="text-[10.5px] text-[#5d625f]">SEASON 2026–27 · SIMULATED PERMITS</div>
        </div>
        <div className="mt-2 flex flex-col gap-1">
          {ms.map((p) => (
            <div key={p.id}>
              <div className="grid grid-cols-[10px_1fr_auto] items-baseline gap-2">
                <i className="block h-2 w-2 rounded-full" style={{ background: w.summary.agencies[p.agency].color }} />
                <span className="truncate">{fmtDate(p.start)} {SHORT_AGENCY[p.agency]}</span><span>{inr(p.reinstate_inr)}</span>
              </div>
              <div className="pl-[18px] text-[10.5px] text-[#5d625f]">{p.id} · {num(p.length_m)} m · {p.duration_d} days{p.approval === 'deemed' ? ' · deemed approval' : ''}</div>
            </div>
          ))}
        </div>
        <div className="my-2 border-t border-dashed border-[#8b8f8c]" />
        <Line k="Road re-laid" v={`${ms.length}×`} />
        <Line k="Days of digging" v={String(days)} />
        <Line k="Shop-days lost" v={num(shopDays)} />
        {ms[0].concreted_on && <Line k="Concreted on" v={fmtDateY(ms[0].concreted_on)} />}
        <div className="my-2 border-t border-dashed border-[#8b8f8c]" />
        <div className="flex justify-between text-[15px] font-bold"><span>PAID</span><span>{inr(paid)}</span></div>
        <div className="flex justify-between text-[11.5px]"><span>of which avoidable</span><span>{inr(c.savings_low_inr)} – {inr(c.savings_high_inr).replace('₹', '')}</span></div>
        {c.p_open_cutoff_now >= 0.5 && <div className="mt-2 px-2 py-1 text-[11px] font-bold" style={{ background: 'repeating-linear-gradient(-45deg,#f5c542 0 8px,#f4f1e6 8px 16px)' }}>{Math.round(c.p_open_cutoff_now * 100)}% CHANCE A TRENCH IS OPEN ON 31 MAY</div>}
        {merged && <div className="stamp">MERGED</div>}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={onMerge} className={`col-span-2 flex items-center justify-center gap-2 rounded-[3px] py-2.5 text-[11.5px] font-bold tracking-[0.14em] transition ${merged ? 'border border-paint text-paint' : 'bg-paint text-bg hover:bg-white'}`}>
          <Merge size={13} /> {merged ? 'UNDO MERGE' : 'MERGE INTO ONE TRENCH'}
        </button>
        <button onClick={onDesk} className="flex items-center justify-center gap-1.5 rounded-[3px] border border-line bg-panel-2 py-2 text-[10.5px] font-semibold tracking-[0.1em] text-ink hover:border-kerb"><ArrowLeftRight size={12} /> MERGE DESK</button>
        <button onClick={onLab} className="flex items-center justify-center gap-1.5 rounded-[3px] border border-line bg-panel-2 py-2 text-[10.5px] font-semibold tracking-[0.1em] text-ink hover:border-kerb"><Layers3 size={12} /> STREET LAB</button>
      </div>

      {merged && (
        <div className="mt-4 anim-fade-up">
          <Eyebrow>The merged plan</Eyebrow>
          <p className="text-[12px] text-ink-2">One window, {fmtDateY(c.merged.start)} – {fmtDateY(c.merged.end)} ({c.merged.duration_d} days). Deepest line first, road surface last.</p>
          <ol className="mt-2 flex flex-col">
            {c.merged.order.map((id, i) => {
              const p = w.byId.get(id)!
              return <li key={id} className="grid grid-cols-[22px_1fr_auto] items-center border-b border-line-soft py-1.5 text-[12px]"><span className="font-mono text-ink-3">{i + 1}</span><span className="text-ink">{SHORT_AGENCY[p.agency]}</span><span className="font-mono text-[11px] text-ink-3">{p.depth_m} m</span></li>
            })}
          </ol>
          <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-[3px] border border-line bg-line">
            <Stat k="Not spent re-laying" v={inr(c.savings_inr)} tone="paint" />
            <Stat k="Fewer closure days" v={String(c.closure_days_saved)} />
            <Stat k="Shop-days given back" v={num(c.shop_days_saved)} />
            <Stat k="Open on 31 May" v={`${Math.round(c.merged.p_open_cutoff * 100)}%`} sub={`was ${Math.round(c.p_open_cutoff_now * 100)}%`} />
          </div>
          {c.merged.compat_blocks.length > 0 && <p className="mt-2 text-[11px] text-ink-3">Can't share a trench: {c.merged.compat_blocks.join(', ')}. Separate cuts, one reinstatement.</p>}
        </div>
      )}

      <div className="mt-4 rounded-[3px] border border-line bg-panel-2 px-3 py-2.5">
        <div className="flex items-center gap-2 text-[12px] font-semibold text-ink"><Box size={13} className="text-kerb" /> Lay spare ducts while it's open</div>
        <p className="mt-1 text-[11.5px] leading-snug text-ink-2">
          {ducts && ducts.future_digs > 0
            ? <>{ducts.future_digs} fibre or power {ducts.future_digs === 1 ? 'dig is' : 'digs are'} likely here in the next two seasons. Two empty ducts in this trench save about <b className="text-paint">{inr(ducts.savings_inr)}</b> and those cuts.</>
            : <>Two empty ducts cost about {inr(2 * c.trench_m * w.summary.ducts.inr_per_m)} now; the next fibre or power line then goes in without cutting this road.</>}
        </p>
      </div>

      <div className="mt-4">
        <button onClick={() => setLang(lang ? null : 'en')} className="text-[10.5px] font-semibold tracking-[0.12em] text-ink-2 hover:text-ink">{lang ? '− HIDE RESIDENT NOTICE' : '+ RESIDENT NOTICE (EN · मराठी · हिंदी)'}</button>
        {lang && (
          <div className="mt-2 anim-fade-up">
            <div className="mb-2 grid grid-cols-3 rounded-[3px] border border-line bg-bg p-0.5" role="group" aria-label="Notice language">
              {(['en', 'mr', 'hi'] as Lang[]).map((l) => (
                <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l} className={`rounded-[2px] py-1 text-[12px] ${lang === l ? 'bg-kerb font-semibold text-bg' : 'text-ink-2'}`}>{l === 'en' ? 'English' : l === 'mr' ? 'मराठी' : 'हिंदी'}</button>
              ))}
            </div>
            <div className="notice" lang={lang}><h4>{n.title}</h4>{n.body.map((b) => <p key={b}>{b}</p>)}</div>
          </div>
        )}
      </div>
      {c.stories.length > 0 && <p className="mt-3 text-[11px] text-ink-3">Scenario: {c.stories[0]}.</p>}
    </div>
  )
}
const Line = ({ k, v }: { k: string; v: string }) => <div className="flex justify-between"><span>{k}</span><span>{v}</span></div>
function Stat({ k, v, sub, tone }: { k: string; v: string; sub?: string; tone?: 'paint' | 'flood' | 'dig' | 'kerb' }) {
  const c = tone === 'paint' ? 'text-paint' : tone === 'flood' ? 'text-flood' : tone === 'dig' ? 'text-dig' : tone === 'kerb' ? 'text-kerb' : 'text-ink'
  return (
    <div className="bg-panel px-2.5 py-2">
      <div className="text-[9.5px] uppercase tracking-wide text-ink-3">{k}</div>
      <div className={`mt-0.5 text-[18px] font-bold leading-none num ${c}`}>{v}</div>
      {sub && <div className="mt-1 text-[9.5px] text-ink-3">{sub}</div>}
    </div>
  )
}

// ------------------------------------------------------------------------------- before you sign
const AGENCY_OPTIONS: AgencyId[] = ['mgl', 'aeml', 'telecom', 'bmc_hyd', 'bmc_swd', 'mmrda']
const VERDICT: Record<Verdict, { t: string; s: string; cls: string }> = {
  refuse: { t: "DON'T SIGN", s: 'This dig wastes money or creates a hazard.', cls: 'verdict-refuse' },
  merge: { t: 'MERGE FIRST', s: 'Another agency digs this stretch. Issue one joint permit.', cls: 'border-2 border-dig text-dig' },
  conditions: { t: 'SIGN WITH CONDITIONS', s: 'No clash, but attach the conditions below.', cls: 'border border-kerb text-kerb' },
  sign: { t: 'SIGN', s: 'No clash, no rule broken.', cls: 'border border-good text-good' },
}
const ICON: Record<Finding['level'], React.ReactNode> = {
  refuse: <Ban size={13} className="text-transit" />, merge: <ArrowLeftRight size={13} className="text-dig" />,
  warn: <CircleAlert size={13} className="text-kerb" />, info: <Info size={13} className="text-ink-3" />, good: <Plus size={13} className="text-good" />,
}

export function CheckPanel({ w, roads }: { w: DigWorld; roads: Road[] }) {
  const [agency, setAgency] = useState<AgencyId>('mgl')
  const [start, setStart] = useState('2027-03-01')
  const [duration, setDuration] = useState(30)
  const res = useMemo(() => (roads.length ? checkPermit(w, { roads, agency, start, duration }) : null), [w, roads, agency, start, duration])
  return (
    <div className="px-4 py-4 anim-fade-up">
      <div className="text-[22px] font-bold leading-tight text-ink">Before you sign</div>
      <p className="mt-1 text-[12px] leading-snug text-ink-2">The check a ward engineer runs before approving a trench: every other agency's plan, the concreting record, what's already underground, the monsoon, exams and drains.</p>
      {!roads.length ? (
        <div className="mt-4 rounded-[3px] border border-dashed border-line px-3 py-4 text-[12px] text-ink-3">Click any road on the map to propose a dig. Pale roads were concreted in the last year.</div>
      ) : res && (
        <>
          <div className="mt-3 text-[14px] font-semibold text-ink">{roads[0].name ?? 'Unnamed lane'} <span className="text-[11.5px] font-normal text-ink-3">· {roads[0].ward} · {num(res.lengthM)} m</span></div>
          <div className="mt-2 grid grid-cols-[1fr_1fr_72px] gap-2">
            <label className="col-span-3 flex flex-col gap-1 text-[10px] tracking-wide text-ink-3">AGENCY
              <select value={agency} onChange={(e) => setAgency(e.target.value as AgencyId)} className="rounded-[3px] border border-line bg-bg px-2 py-1.5 text-[12.5px] text-ink">
                {AGENCY_OPTIONS.map((a) => <option key={a} value={a}>{w.summary.agencies[a].name}</option>)}
              </select>
            </label>
            <label className="col-span-2 flex flex-col gap-1 text-[10px] tracking-wide text-ink-3">START
              <input type="date" value={start} min={w.summary.as_of} onChange={(e) => e.target.value && setStart(e.target.value)} className="rounded-[3px] border border-line bg-bg px-2 py-1.5 text-[12.5px] text-ink [color-scheme:dark]" />
            </label>
            <label className="flex flex-col gap-1 text-[10px] tracking-wide text-ink-3">DAYS
              <input type="number" min={3} max={240} value={duration} onChange={(e) => setDuration(Math.max(1, +e.target.value || 1))} className="rounded-[3px] border border-line bg-bg px-2 py-1.5 text-[12.5px] text-ink" />
            </label>
          </div>
          <div className={`mt-3 rounded-[3px] px-3 py-2.5 ${VERDICT[res.verdict].cls}`} role="status">
            <div className="text-[22px] font-extrabold tracking-[0.06em] leading-none">{VERDICT[res.verdict].t}</div>
            <div className="mt-1 text-[11.5px] opacity-90">{VERDICT[res.verdict].s}</div>
          </div>
          <ul className="mt-2 flex flex-col">
            {res.findings.map((f) => (
              <li key={f.title} className="grid grid-cols-[18px_1fr] gap-2 border-b border-line-soft py-2">
                <span className="mt-0.5">{ICON[f.level]}</span>
                <div><div className="text-[12.5px] font-semibold text-ink">{f.title}</div><p className="mt-0.5 text-[11.5px] leading-snug text-ink-2">{f.detail}</p></div>
              </li>
            ))}
          </ul>
          {res.suggestion && (
            <div className="mt-3 rounded-[3px] border-l-2 border-paint bg-panel-2 px-3 py-2.5">
              <div className="text-[12.5px] font-semibold text-ink">Joint permit with {SHORT_AGENCY[res.suggestion.partner.agency]} ({res.suggestion.partner.id})</div>
              <p className="mt-1 text-[11.5px] text-ink-2">Dig together {fmtDateY(res.suggestion.start)} – {fmtDateY(res.suggestion.end)}. Saves about <b className="text-paint">{inr(res.suggestion.savingsInr)}</b> of re-laying and {res.suggestion.daysSaved} closure days.</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ------------------------------------------------------------------------------------- who pays
export function PeoplePanel({ w, permit, onPick }: { w: DigWorld; permit: Permit | null; onPick: (p: Permit) => void }) {
  const top = useMemo(() => [...w.current].sort((a, b) => b.shop_days - a.shop_days).slice(0, 7), [w])
  const K = w.summary.kpis
  return (
    <div className="px-4 py-4 anim-fade-up">
      <div className="text-[22px] font-bold leading-tight text-ink">Who pays</div>
      <p className="mt-1 text-[12px] leading-snug text-ink-2">The bill isn't only rupees: the walk to school, the shop with a trench at its door, the ambulance behind a barricade.</p>
      {permit ? (
        <div className="mt-3">
          <div className="text-[14px] font-semibold text-ink">{permit.road}</div>
          <div className="text-[11.5px] text-ink-3">{SHORT_AGENCY[permit.agency]} · {fmtDate(permit.start)} – {fmtDate(permit.planned_end)} · {num(permit.length_m)} m · {permit.contractor}</div>
          <div className="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-[3px] border border-line bg-line">
            <Stat k="Live within 250 m" v={num(permit.residents_250m)} />
            <Stat k="Shops at the trench" v={String(permit.shops)} sub={`${num(permit.shop_days)} shop-days`} />
            <Stat k="Schools within 200 m" v={String(permit.schools)} />
            <Stat k="Clinics within 200 m" v={String(permit.health)} />
            <Stat k="Extra walk" v={`${permit.detour_m} m`} />
            <Stat k="Bus stops on it" v={String(permit.bus_stops_blocked)} />
          </div>
          <ul className="mt-2 flex flex-col gap-1.5 text-[11.5px]">
            {permit.ambulance_route && <Flag icon={<AlertTriangle size={12} className="text-kerb" />} t="Ambulance route" d="A hospital or clinic sits on this main road. Keep one lane open and tell EMS first." />}
            {permit.exam_clash && <Flag icon={<GraduationCap size={12} className="text-kerb" />} t="During board exams" d={`Dug while SSC/HSC exams run, with ${permit.schools} school${permit.schools > 1 ? 's' : ''} within 200 m.`} />}
            {permit.drain_risk && <Flag icon={<Droplets size={12} className="text-flood" />} t={`Open in May near ${permit.drain_risk}`} d="A waterlogging spot: spoil washes into the drains before the first rain." />}
            {permit.strike.map((s) => <Flag key={s} icon={<Ban size={12} className="text-transit" />} t="Strike risk" d={`This dig is ${s}.`} />)}
            {permit.known_lines.length > 0 && <Flag icon={<Layers3 size={12} className="text-ink-2" />} t="Already underground" d={permit.known_lines.join(' · ')} />}
          </ul>
        </div>
      ) : <div className="mt-4 rounded-[3px] border border-dashed border-line px-3 py-4 text-[12px] text-ink-3">Click a trench on the map to see who lives and works around it.</div>}
      <div className="mt-5"><Eyebrow>Most shopfronts dug up</Eyebrow></div>
      <ul className="flex flex-col">
        {top.map((p) => (
          <li key={p.id}><button onClick={() => onPick(p)} className="grid w-full grid-cols-[1fr_auto] gap-x-2 border-b border-line-soft py-2 text-left hover:bg-panel-2/60">
            <span className="text-[12.5px] font-semibold text-ink">{p.road}</span><span className="row-span-2 self-center text-[15px] font-bold text-dig num">{num(p.shop_days)}</span>
            <span className="text-[11px] text-ink-3">{SHORT_AGENCY[p.agency]} · {p.shops} shops × {p.duration_d} days</span>
          </button></li>
        ))}
      </ul>
      <p className="mt-3 text-[11px] leading-snug text-ink-3">Season: {num(K.shop_days)} shop-days · {K.schools_near_digs} digs beside schools · {K.ambulance_routes} on hospital routes. Population: {w.summary.population_source.split(',')[0]}.</p>
    </div>
  )
}
const Flag = ({ icon, t, d }: { icon: React.ReactNode; t: string; d: string }) => (
  <li className="grid grid-cols-[16px_1fr] gap-2 rounded-[3px] border border-line bg-panel-2 px-2.5 py-2"><span className="mt-0.5">{icon}</span><div><div className="font-semibold text-ink">{t}</div><div className="mt-0.5 leading-snug text-ink-2">{d}</div></div></li>
)

// --------------------------------------------------------------------------------- monsoon watch
export function MonsoonPanel({ w, onPick }: { w: DigWorld; onPick: (p: Permit) => void }) {
  const S = w.summary
  const risky = useMemo(() => [...w.current].filter((p) => p.p_open_cutoff >= 0.3 && p.status !== 'completed').sort((a, b) => b.p_open_cutoff - a.p_open_cutoff).slice(0, 8), [w])
  const overdue = w.current.filter((p) => p.status === 'overdue')
  const drain = w.current.filter((p) => p.drain_risk)
  const settle = w.permits.filter((p) => p.settlement_watch).length
  const cmap = new Map(S.contractors.map((c) => [c.name, c]))
  return (
    <div className="px-4 py-4 anim-fade-up">
      <div className="flex items-end justify-between">
        <div className="text-[22px] font-bold leading-tight text-ink">Monsoon watch</div>
        <div className="text-right"><div className="text-[24px] font-bold leading-none text-flood num">{S.days_to_cutoff}</div><div className="text-[9.5px] tracking-wide text-ink-3">DAYS TO 31 MAY</div></div>
      </div>
      <p className="mt-1 text-[12px] leading-snug text-ink-2">Odds use the planned dates and how badly road works in these wards usually overrun.</p>

      <div className="mt-4"><Eyebrow>Likely still open on 31 May</Eyebrow></div>
      <ul className="flex flex-col">
        {risky.map((p) => (
          <li key={p.id}><button onClick={() => onPick(p)} className="w-full border-b border-line-soft py-2 text-left hover:bg-panel-2/60">
            <div className="flex justify-between gap-2"><span className="text-[12.5px] font-semibold text-ink">{p.road}</span><span className="text-[14px] font-bold text-flood num">{Math.round(p.p_open_cutoff * 100)}%</span></div>
            <div className="text-[11px] text-ink-3">{SHORT_AGENCY[p.agency]} · starts {fmtDate(p.start)} · {p.duration_d} days</div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-bg"><div className="h-full rounded-full bg-flood" style={{ width: `${p.p_open_cutoff * 100}%` }} /></div>
          </button></li>
        ))}
      </ul>

      <div className="mt-5"><Eyebrow>Spoil into the drains</Eyebrow></div>
      <p className="text-[11.5px] leading-snug text-ink-2">{drain.length} trenches stay open in May within 150 m of a known waterlogging spot ({S.flood_spots.map((f) => f.name).join(', ')}).</p>
      <ul className="mt-1 flex flex-col">
        {drain.slice(0, 5).map((p) => <li key={p.id}><button onClick={() => onPick(p)} className="flex w-full justify-between border-b border-line-soft py-1.5 text-left text-[11.5px] hover:bg-panel-2/60"><span className="text-ink">{p.road}</span><span className="text-flood">{p.drain_risk}</span></button></li>)}
      </ul>

      <div className="mt-5"><Eyebrow>Past their deadline</Eyebrow></div>
      <ul className="flex flex-col">
        {overdue.map((p) => {
          const c = cmap.get(p.contractor)
          return (
            <li key={p.id}><button onClick={() => onPick(p)} className="w-full border-b border-line-soft py-2 text-left hover:bg-panel-2/60">
              <div className="flex justify-between"><span className="text-[12.5px] font-semibold text-ink">{p.road}</span><span className="text-[13px] font-bold text-transit num">{p.overdue_days}d late</span></div>
              <div className="text-[11px] text-ink-3">Escalate: <b className="text-ink-2">{p.contractor}</b>{c ? ` (late on ${c.late} of ${c.past_digs} past jobs)` : ''} → <b className="text-ink-2">{SHORT_AGENCY[p.agency]}</b> → <b className="text-ink-2">{p.ward} ward AE</b></div>
            </button></li>
          )
        })}
      </ul>

      <div className="mt-5"><Eyebrow>Contractor track record</Eyebrow></div>
      <ul className="flex flex-col">
        {S.contractors.map((c) => (
          <li key={c.name} className="grid grid-cols-[1fr_auto] items-center gap-x-2 border-b border-line-soft py-1.5">
            <span className="text-[12px] text-ink">{c.name}</span>
            <span className={`text-[12px] font-bold num ${c.late_share >= 0.5 ? 'text-transit' : c.late_share >= 0.3 ? 'text-kerb' : 'text-good'}`}>{Math.round(c.late_share * 100)}% late</span>
            <span className="col-span-2 text-[10.5px] text-ink-3">{c.late} of {c.past_digs} past jobs overran (median {c.median_overrun_d} days) · {c.this_season} permits this season</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[10.5px] text-ink-3">Simulated history. Use it to weight permits, not to blacklist.</p>

      <div className="mt-5"><Eyebrow>After the rain</Eyebrow></div>
      <p className="text-[11.5px] leading-snug text-ink-2">{settle} trenches were refilled in the last year. Refilled trenches settle into potholes: inspect them after the monsoon and bill the agency that dug them.</p>

      <div className="mt-5"><Eyebrow>Air while digging</Eyebrow></div>
      <ul className="flex flex-col">
        {Object.entries(S.aqi).map(([ward, a]) => (
          <li key={ward} className="flex justify-between border-b border-line-soft py-1.5 text-[11.5px]">
            <span className="text-ink">{S.wards[ward] ?? ward}</span>
            <span className="text-ink-3 num">{a.live ? `PM10 ${a.pm10_mean} µg/m³ · ${a.days_over_limit}/${a.days} days over limit` : 'offline'}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

