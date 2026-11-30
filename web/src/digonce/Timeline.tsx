import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { addDays, daysBetween, fmtDate, fmtDateY, openOn } from './data'
import type { DigWorld } from './data'

const END = '2027-09-30'
const M = { l: 12, r: 12, t: 22, b: 20 }

interface Props { w: DigWorld; date: string; setDate: (d: string) => void; merged: Set<string> }

/** Season strip: km of trench open each day, the freeze, the 31 May stop line and the monsoon. */
export function SeasonTimeline({ w, date, setDate, merged }: Props) {
  const S = w.summary
  const start = S.season_start
  const n = daysBetween(start, END)
  const svg = useRef<SVGSVGElement>(null)
  const [W, setW] = useState(900)
  const [hoverX, setHoverX] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const H = 96

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    if (svg.current) ro.observe(svg.current)
    return () => ro.disconnect()
  }, [])

  const series = useMemo(() => {
    const ms = w.clusters.filter((c) => merged.has(c.id))
    const inMerged = new Set(ms.flatMap((c) => c.members))
    const out: { day: string; km: number }[] = []
    for (let i = 0; i <= n; i += 2) {
      const day = addDays(start, i)
      let m = 0
      for (const p of w.current) if (!inMerged.has(p.id) && openOn(p, day)) m += p.length_m
      for (const c of ms) if (c.merged.start <= day && day <= c.merged.end) m += Math.max(...c.members.map((id) => w.byId.get(id)!.length_m))
      out.push({ day, km: m / 1000 })
    }
    return out
  }, [w, merged, n, start])

  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => {
      const next = addDays(date, 3)
      if (next > END) { setPlaying(false); return }
      setDate(next)
    }, 55)
    return () => clearInterval(id)
  }, [playing, date, setDate])

  const iw = Math.max(W - M.l - M.r, 100), ih = H - M.t - M.b
  const x = (day: string) => M.l + (daysBetween(start, day) / n) * iw
  const max = Math.max(4, ...series.map((s) => s.km))
  const y = (km: number) => M.t + ih - (km / max) * ih
  const area = `M${x(series[0].day)},${y(0)} ` + series.map((s) => `L${x(s.day)},${y(s.km)}`).join(' ') + ` L${x(series[series.length - 1].day)},${y(0)} Z`
  const line = series.map((s, i) => `${i ? 'L' : 'M'}${x(s.day)},${y(s.km)}`).join(' ')
  const toDate = (px: number) => addDays(start, Math.round(Math.min(Math.max((px - M.l) / iw, 0), 1) * n))
  const idx = (day: string) => Math.round((daysBetween(start, day) / n) * (series.length - 1))
  const cur = series[idx(date)]
  const hv = hoverX !== null ? series[Math.round(Math.min(Math.max((hoverX - M.l) / iw, 0), 1) * (series.length - 1))] : null
  const first = new Date(start + 'T00:00:00Z')
  const months = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1)).toISOString().slice(0, 10))
  const rect = () => svg.current!.getBoundingClientRect()

  return (
    <div className="absolute inset-x-3 bottom-3 z-10 flex items-stretch gap-3 rounded-[3px] border border-line bg-panel/94 backdrop-blur px-3 py-2">
      <div className="flex w-[150px] shrink-0 flex-col justify-center gap-1.5">
        <button
          onClick={() => { if (date >= END) setDate(start); setPlaying(!playing) }}
          className="flex w-max items-center gap-1.5 rounded-[2px] bg-kerb px-2.5 py-1 text-[10.5px] font-bold tracking-[0.14em] text-bg hover:brightness-110"
        >
          {playing ? <Pause size={11} fill="currentColor" /> : <Play size={11} fill="currentColor" />} {playing ? 'PAUSE' : 'PLAY SEASON'}
        </button>
        <div className="text-[19px] font-bold leading-none text-ink num">{fmtDateY(date)}</div>
        <div className="text-[10.5px] text-ink-3 num">{cur?.km.toFixed(1)} km of trench open</div>
      </div>
      <svg
        ref={svg} className="h-[96px] min-w-0 flex-1 cursor-ew-resize touch-none" role="slider" tabIndex={0}
        aria-label="Season date" aria-valuetext={fmtDateY(date)} aria-valuemin={0} aria-valuemax={n} aria-valuenow={daysBetween(start, date)}
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); setPlaying(false); setDate(toDate(e.clientX - rect().left)) }}
        onPointerMove={(e) => { if (e.buttons === 1) setDate(toDate(e.clientX - rect().left)); setHoverX(e.clientX - rect().left) }}
        onPointerLeave={() => setHoverX(null)}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') setDate(addDays(date, 7)); if (e.key === 'ArrowLeft') setDate(addDays(date, -7)) }}
      >
        <defs>
          <pattern id="tl-rain" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="#3FA7DC" strokeOpacity="0.35" strokeWidth="1" />
          </pattern>
        </defs>
        <rect x={x(S.cutoff)} y={M.t} width={x(END) - x(S.cutoff)} height={ih} fill="url(#tl-rain)" />
        <text x={x(S.cutoff) + 6} y={M.t + 11} fill="#3FA7DC" className="text-[10px] font-semibold tracking-[0.12em]">MONSOON</text>
        <path d={area} fill="#F08A45" opacity={0.2} />
        <path d={line} fill="none" stroke="#F08A45" strokeWidth={1.6} />
        <line x1={M.l} x2={M.l + iw} y1={y(0)} y2={y(0)} stroke="#263244" />
        {months.map((m) => <text key={m} x={x(m) + 3} y={H - 5} fill="#6B7A8F" className="font-mono text-[9.5px]">{fmtDate(m).split(' ')[1].toUpperCase()}</text>)}
        <text x={M.l + iw} y={M.t - 8} textAnchor="end" fill="#6B7A8F" className="font-mono text-[9.5px]">{max.toFixed(0)} KM OPEN</text>
        <line x1={x(S.as_of)} x2={x(S.as_of)} y1={M.t} y2={y(0)} stroke="#E6EDF6" strokeDasharray="2 3" opacity={0.6} />
        <text x={x(S.as_of) + 4} y={M.t - 8} fill="#A3B1C4" className="font-mono text-[9.5px]">TODAY</text>
        <line x1={x(S.freeze)} x2={x(S.freeze)} y1={M.t} y2={y(0)} stroke="#F5C400" strokeDasharray="4 3" opacity={0.8} />
        <text x={x(S.freeze) + 4} y={M.t - 8} fill="#F5C400" className="font-mono text-[9.5px]">FREEZE</text>
        {/* the stop line */}
        <rect x={x(S.cutoff) - 3} y={M.t - 2} width={6} height={ih + 2} fill="#F2F2EC" />
        <text x={x(S.cutoff) - 6} y={M.t - 8} textAnchor="end" fill="#F2F2EC" className="text-[10px] font-extrabold tracking-[0.16em]">STOP · 31 MAY</text>
        <line x1={x(date)} x2={x(date)} y1={M.t - 4} y2={y(0) + 3} stroke="#F5C400" strokeWidth={2.5} />
        <circle cx={x(date)} cy={y(cur?.km ?? 0)} r={4.5} fill="#F5C400" stroke="#080B12" strokeWidth={2} />
        {hv && hoverX !== null && (
          <g pointerEvents="none">
            <line x1={x(hv.day)} x2={x(hv.day)} y1={M.t} y2={y(0)} stroke="#A3B1C4" strokeDasharray="1 3" />
            <text x={Math.min(x(hv.day) + 6, W - 110)} y={M.t + 24} fill="#E6EDF6" className="num text-[10.5px] font-semibold">{fmtDate(hv.day)} · {hv.km.toFixed(1)} km</text>
          </g>
        )}
      </svg>
    </div>
  )
}
