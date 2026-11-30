import { Ban, Box, Droplets, FileSignature, GraduationCap, Hammer, Hourglass, Layers3 } from 'lucide-react'
import { inr, num } from './data'
import type { DigWorld } from './data'
import { mergeTotals } from './logic'

/** Left-rail summary in dig-once mode; numbers recount as clashes are merged. */
export function DigSummary({ w, merged, onMergeAll, onReset }: { w: DigWorld; merged: Set<string>; onMergeAll: () => void; onReset: () => void }) {
  const K = w.summary.kpis
  const t = mergeTotals(w, merged)
  const left = K.savings_inr - t.recovered
  return (
    <section className="border-b border-line-soft px-4 py-3.5">
      <div className="mb-2.5 flex items-baseline justify-between">
        <h2 className="eyebrow">Dig once · this season</h2>
        <span className="text-[9.5px] text-ink-3">simulated permits</span>
      </div>
      <div className="asphalt relative overflow-hidden rounded-[3px] border border-line px-3 pb-3 pt-2.5">
        <div className="absolute inset-x-0 top-0 h-[3px] hatch-kerb opacity-90" />
        <div className={`mt-1 text-[34px] font-extrabold leading-none tracking-[-0.01em] num ${t.recovered ? 'text-paint' : 'text-kerb'}`}>{inr(left)}</div>
        <div className="mt-1 text-[11px] leading-snug text-ink-2">{t.recovered ? 'still to be spent re-laying roads' : 'spent re-laying roads that were just dug'}</div>
        {t.recovered > 0 && <div className="mt-1 text-[11px] font-semibold text-good">{inr(t.recovered)} recovered by merging</div>}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-[3px] border border-line bg-line">
        <Cell k="Closure days avoidable" v={num(K.closure_days_saved - t.daysBack)} sub={t.daysBack ? `${num(t.daysBack)} given back` : `${K.clusters} clashing stretches`} />
        <Cell k="Open on 31 May" v={String(Math.round(t.openAfter))} sub={t.openAfter < K.expected_open_on_cutoff - 0.5 ? `was ${Math.round(K.expected_open_on_cutoff)}` : `${num(K.expected_open_m_on_cutoff)} m of trench`} tone="flood" />
        <Cell k="New roads re-dug" v={String(t.redigLeft)} sub="concreted < 12 months" tone="bad" />
        <Cell k="Permits" v={String(K.permits_this_season)} sub={`${K.trench_km} km of trench`} />
      </div>
      <div className="mt-2 flex gap-2">
        <button onClick={onMergeAll} disabled={merged.size === w.clusters.length} className="flex-1 rounded-[3px] bg-paint py-2 text-[10.5px] font-bold tracking-[0.14em] text-bg hover:bg-white disabled:opacity-40">MERGE EVERY CLASH</button>
        {merged.size > 0 && <button onClick={onReset} className="rounded-[3px] border border-line px-3 text-[10.5px] font-semibold tracking-[0.1em] text-ink-2 hover:text-ink">RESET</button>}
      </div>

      <h3 className="eyebrow !text-[9px] mb-1.5 mt-4">Costs nobody books</h3>
      <ul className="flex flex-col gap-1 text-[11.5px]">
        <Row icon={<FileSignature size={12} />} n={K.deemed_approvals} t="gas permits signed without a clash check (deemed approval)" />
        <Row icon={<Ban size={12} />} n={K.strike_risk_digs} t="digs near a trunk water main or a known line" />
        <Row icon={<Layers3 size={12} />} n={K.known_lines_digs} t="digs over lines already in the ground" />
        <Row icon={<Droplets size={12} />} n={K.drain_risk_digs} t="trenches open in May at waterlogging spots" />
        <Row icon={<GraduationCap size={12} />} n={K.exam_clash_digs} t="digs beside schools during board exams" />
        <Row icon={<Hourglass size={12} />} n={K.overdue} t="trenches past their deadline" />
        <Row icon={<Hammer size={12} />} n={K.settlement_watch} t="refilled trenches that will sink into potholes" />
        <Row icon={<Box size={12} />} n={K.spare_duct_future_digs} t={`future cuts avoidable with spare ducts (~${inr(K.spare_duct_savings_inr)})`} />
      </ul>
    </section>
  )
}

function Cell({ k, v, sub, tone }: { k: string; v: string; sub?: string; tone?: 'flood' | 'bad' }) {
  const c = tone === 'flood' ? 'text-flood' : tone === 'bad' ? 'text-transit' : 'text-ink'
  return (
    <div className="bg-panel px-2.5 py-2">
      <div className="text-[9.5px] uppercase tracking-wide text-ink-3">{k}</div>
      <div className={`mt-0.5 text-[19px] font-bold leading-none num ${c}`}>{v}</div>
      {sub && <div className="mt-1 text-[9.5px] leading-tight text-ink-3">{sub}</div>}
    </div>
  )
}
const Row = ({ icon, n, t }: { icon: React.ReactNode; n: number; t: string }) => (
  <li className="grid grid-cols-[14px_32px_1fr] items-start gap-1.5 text-ink-2">
    <span className="mt-[3px] text-ink-3">{icon}</span><span className="text-right font-bold text-ink num">{n}</span><span className="leading-snug">{t}</span>
  </li>
)
