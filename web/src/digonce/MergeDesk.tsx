// Merge desk: drag each agency's dig along the calendar. Digs whose dates overlap share one trench.
import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { addDays, daysBetween, fmtDate, inr, SHORT_AGENCY } from './data'
import type { Cluster, DigWorld } from './data'
import { trenchGroups } from './logic'

const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

export function MergeDesk({ w, c, merged, onApply, onClose }: { w: DigWorld; c: Cluster; merged: boolean; onApply: () => void; onClose: () => void }) {
  const ms = useMemo(() => c.members.map((id) => w.byId.get(id)!).sort((a, b) => a.start.localeCompare(b.start)), [w, c])
  const first = ms[0].start, lastEnd = ms.reduce((m, p) => (p.planned_end > m ? p.planned_end : m), ms[0].planned_end)
  const axis0 = `${first.slice(0, 7)}-01`
  const lastD = new Date(lastEnd + 'T00:00:00Z')
  const axis1 = new Date(Date.UTC(lastD.getUTCFullYear(), lastD.getUTCMonth() + 2, 1)).toISOString().slice(0, 10)
  const N = Math.max(120, daysBetween(axis0, axis1))
  const base = useMemo(() => ms.map((p) => daysBetween(axis0, p.start)), [ms, axis0])
  const [starts, setStarts] = useState(base)
  const [sel, setSel] = useState<number | null>(null)
  const track = useRef<HTMLDivElement>(null)
  const drag = useRef<{ i: number; x0: number; s0: number } | null>(null)
  const cutDay = daysBetween(axis0, w.summary.cutoff)
  const freezeDay = daysBetween(axis0, w.summary.freeze)

  useEffect(() => { setStarts(base) }, [base])

  const groups = trenchGroups(ms.map((p, i) => ({ id: p.id, start: starts[i], dur: p.duration_d })))
  const byId = new Map(ms.map((p) => [p.id, p]))
  const relay = groups.reduce((s, g) => s + Math.max(...g.ids.map((id) => byId.get(id)!.reinstate_inr)), 0)
  const relayBefore = ms.reduce((s, p) => s + p.reinstate_inr, 0)
  const closed = groups.reduce((s, g) => s + (g.end - g.start), 0)
  const open31 = groups.some((g) => g.end > cutDay && g.start < cutDay + 120)
  const groupOf = new Map(groups.flatMap((g, k) => g.ids.map((id) => [id, k] as [string, number])))

  const ppd = () => (track.current ? track.current.getBoundingClientRect().width / N : 4)
  const move = (i: number, ns: number) => {
    const dur = ms[i].duration_d
    ns = Math.max(0, Math.min(N - dur, ns))
    starts.forEach((sj, j) => { if (j !== i && Math.abs(ns - sj) <= 3) ns = sj })
    setStarts((s) => s.map((v, j) => (j === i ? ns : v)))
  }
  const months: { left: number; label: string }[] = []
  for (let m = new Date(axis0 + 'T00:00:00Z'); m.toISOString().slice(0, 10) < axis1; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1)))
    months.push({ left: (daysBetween(axis0, m.toISOString().slice(0, 10)) / N) * 100, label: MON[m.getUTCMonth()] })
  const pct = (d: number) => `${(d / N) * 100}%`
  const lineUp = () => setStarts(ms.map(() => daysBetween(axis0, c.merged.start < first ? first : c.merged.start)))

  return (
    <div className="fixed inset-0 z-40 flex flex-col asphalt text-paint anim-fade-in" role="dialog" aria-modal="true" aria-label={`Merge desk: ${c.roads[0]}`}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
      <div className="h-[6px] shrink-0 bg-kerb" />
      <header className="flex items-end justify-between gap-6 px-10 pt-7">
        <div>
          <div className="font-mono text-[12px] tracking-[0.14em] text-kerb">{c.roads[0].toUpperCase()} · {c.wards.join('/')} WARD · {ms.length} PERMITS</div>
          <h1 className="mt-1 text-[46px] font-black leading-[0.95] tracking-[0.01em]">DRAG THE DIGS TOGETHER</h1>
        </div>
        <div className="flex gap-8">
          <Big v={`${groups.length}×`} k="ROAD CUT" />
          <Big v={inr(relay).replace('₹', '₹ ')} k={`RE-LAYING · WAS ${inr(relayBefore)}`} />
          <Big v={String(closed)} k="DAYS CLOSED" />
          <Big v={open31 ? 'YES' : 'NO'} k="OPEN ON 31 MAY" tone={open31 ? '#3FA7DC' : '#F2F2EC'} />
          <button onClick={onClose} aria-label="Close merge desk" className="self-start rounded-[3px] border-2 border-paint/70 p-1.5 hover:bg-paint hover:text-bg"><X size={18} /></button>
        </div>
      </header>

      <div className="relative mx-10 mt-6 flex flex-1 flex-col border-y-[5px] border-kerb pb-3 pt-9 min-h-0">
        <div ref={track} className="pointer-events-none absolute bottom-0 left-[220px] right-0 top-0">
          {months.map((m) => <div key={m.left} className="absolute top-2 font-mono text-[12px] font-semibold text-[#B9BAB2]" style={{ left: `${m.left}%` }}>{m.label}</div>)}
          {groups.filter((g) => g.ids.length > 1).map((g) => (
            <div key={g.start}>
              <div className="absolute bottom-1 top-8 border-x-2 border-kerb" style={{ left: pct(g.start), width: pct(g.end - g.start), background: 'repeating-linear-gradient(-45deg, rgba(245,196,0,.2) 0 10px, rgba(245,196,0,.06) 10px 20px)' }} />
              <div className="absolute -bottom-7 whitespace-nowrap text-[12px] font-extrabold tracking-[0.08em] text-kerb" style={{ left: pct(g.start) }}>ONE TRENCH · {g.ids.length} LINES</div>
            </div>
          ))}
          {freezeDay > 0 && freezeDay < N && <><div className="absolute bottom-1 top-8 border-l-[3px] border-dashed border-paint/60" style={{ left: pct(freezeDay) }} /><div className="absolute top-0 ml-1.5 font-mono text-[11px] font-bold" style={{ left: pct(freezeDay) }}>FREEZE</div></>}
          {cutDay > 0 && cutDay < N && <>
            <div className="absolute bottom-1 top-8 w-[14px] bg-paint" style={{ left: pct(cutDay) }} />
            <div className="absolute top-1/2 origin-top-left -rotate-90 whitespace-nowrap text-[26px] font-black tracking-[0.14em]" style={{ left: `calc(${pct(cutDay)} + 22px)` }}>STOP · 31 MAY</div>
          </>}
        </div>
        <div className="flex flex-1 flex-col justify-around">
          {ms.map((p, i) => {
            const shared = (groups[groupOf.get(p.id)!]?.ids.length ?? 1) > 1
            const late = starts[i] + p.duration_d > cutDay
            return (
              <div key={p.id} className="relative flex min-h-[48px] flex-1 items-center border-b-[3px] border-dashed border-paint/45 last:border-b-0">
                <div className="flex w-[220px] shrink-0 flex-col pr-3">
                  <span className="text-[17px] font-extrabold">{SHORT_AGENCY[p.agency]}</span>
                  <span className="font-mono text-[11px] text-[#B9BAB2]">{p.id} · {p.depth_m} M · {inr(p.reinstate_inr)}</span>
                </div>
                <div className="relative h-full flex-1">
                  <button
                    aria-label={`${SHORT_AGENCY[p.agency]}, ${fmtDate(addDays(axis0, starts[i]))} for ${p.duration_d} days. Arrow keys move it by a week.`}
                    onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { i, x0: e.clientX, s0: starts[i] }; setSel(i) }}
                    onPointerMove={(e) => { if (drag.current?.i === i) move(i, drag.current.s0 + Math.round((e.clientX - drag.current.x0) / ppd())) }}
                    onPointerUp={() => { drag.current = null }}
                    onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); move(i, starts[i] + 7) } if (e.key === 'ArrowLeft') { e.preventDefault(); move(i, starts[i] - 7) } }}
                    onFocus={() => setSel(i)}
                    className="absolute top-1/2 h-[38px] -translate-y-1/2 cursor-grab touch-none overflow-hidden whitespace-nowrap rounded-[3px] px-2.5 text-left text-[13px] font-extrabold text-[#111] active:cursor-grabbing focus-visible:outline-3 focus-visible:outline-kerb"
                    style={{
                      left: pct(starts[i]), width: pct(p.duration_d), background: w.summary.agencies[p.agency].color,
                      border: `3px solid ${sel === i ? '#F5C400' : shared ? '#F2F2EC' : '#111'}`,
                      boxShadow: late ? '0 0 0 3px #14171C, 0 0 0 6px #3FA7DC' : 'none',
                    }}
                  >
                    {fmtDate(addDays(axis0, starts[i])).toUpperCase()} · {p.duration_d} D{late ? ' · IN THE RAIN' : ''}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <footer className="flex items-center justify-between gap-6 px-10 pb-6 pt-10">
        <p className="max-w-[72ch] text-[14px] text-[#DADAD3]">Drag a bar sideways, or select it and use ← →. Digs whose dates overlap share one trench: the road is cut once and re-laid once. Bars snap together within three days.</p>
        <div className="flex gap-2.5">
          <PaintBtn onClick={lineUp}>LINE THEM UP</PaintBtn>
          <PaintBtn onClick={() => setStarts(base)}>RESET</PaintBtn>
          <button
            onClick={() => { if (!merged) onApply(); onClose() }}
            disabled={groups.length !== 1 && !merged}
            className="rounded-[3px] bg-kerb px-4 py-2.5 text-[13px] font-extrabold tracking-[0.08em] text-[#111] disabled:opacity-35"
          >{merged ? 'ALREADY MERGED · CLOSE' : groups.length === 1 ? 'APPLY AS ONE JOINT PERMIT' : `${groups.length} TRENCHES LEFT`}</button>
        </div>
      </footer>
    </div>
  )
}
const Big = ({ v, k, tone }: { v: string; k: string; tone?: string }) => (
  <div><div className="text-[36px] font-black leading-none num" style={{ color: tone }}>{v}</div><div className="mt-1 font-mono text-[11px]">{k}</div></div>
)
const PaintBtn = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick} className="rounded-[3px] border-[3px] border-paint px-4 py-2 text-[13px] font-extrabold tracking-[0.06em] hover:bg-paint hover:text-[#14171C]">{children}</button>
)
