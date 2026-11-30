// Street lab: an exploded axonometric of one clash's road. Each utility is a sheet at its depth;
// patches pile up on the surface as the weeks pass; "Merge" cuts the road once.
import { useEffect, useMemo, useState } from 'react'
import { Pause, Play, RotateCcw, RotateCw, X } from 'lucide-react'
import { addDays, daysBetween, fmtDate, fmtDateY, inr, SHORT_AGENCY } from './data'
import type { Cluster, DigWorld, Permit } from './data'

const INK = '#1B2A33'
const PATCH = ['#8A8D85', '#A4A79F', '#7C7F78', '#B1B3AB', '#93968E', '#6F726B', '#9C9F97', '#81847D']
type Preset = 'iso' | 'top' | 'section'

/** Where each dig sits along the road: project its points onto the clash's main axis. */
function alongRoad(ms: Permit[]) {
  const pts = ms.flatMap((p) => p.paths.flat())
  const mx = pts.reduce((s, q) => s + q[0], 0) / pts.length, my = pts.reduce((s, q) => s + q[1], 0) / pts.length
  const k = Math.cos((my * Math.PI) / 180)
  let sxx = 0, syy = 0, sxy = 0
  for (const [x, y] of pts) { const dx = (x - mx) * k, dy = y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  const proj = (x: number, y: number) => (x - mx) * k * Math.cos(ang) + (y - my) * Math.sin(ang)
  const all = pts.map(([x, y]) => proj(x, y))
  const lo = Math.min(...all), hi = Math.max(...all)
  return new Map(ms.map((p) => {
    const v = p.paths.flat().map(([x, y]) => proj(x, y))
    return [p.id, { from: ((Math.min(...v) - lo) / (hi - lo || 1)) * 100, to: ((Math.max(...v) - lo) / (hi - lo || 1)) * 100 }]
  }))
}

export function StreetLab({ w, c, merged: appMerged, onMerge, onClose }: { w: DigWorld; c: Cluster; merged: boolean; onMerge: () => void; onClose: () => void }) {
  const ms = useMemo(() => c.members.map((id) => w.byId.get(id)!).sort((a, b) => a.start.localeCompare(b.start)), [w, c])
  const extent = useMemo(() => alongRoad(ms), [ms])
  const utils = useMemo(() => {
    const seen = new Map<string, Permit>()
    for (const p of [...ms].sort((a, b) => a.depth_m - b.depth_m)) if (p.utility !== 'road' && !seen.has(p.utility)) seen.set(p.utility, p)
    return [...seen.values()]
  }, [ms])
  const lane = (u: string) => { const i = utils.findIndex((x) => x.utility === u); return 14 + (i + 0.5) * (62 / Math.max(utils.length, 1)) }
  const week0 = addDays(ms[0].start, -14)
  const weeks = Math.ceil(daysBetween(week0, ms.reduce((m, p) => (p.planned_end > m ? p.planned_end : m), ms[0].planned_end)) / 7) + 2
  const [day, setDay] = useState(Math.round(weeks * 0.55))
  const [preset, setPreset] = useState<Preset>('iso')
  const [tilt, setTilt] = useState(58), [rot, setRot] = useState(-38), [explode, setExplode] = useState(55)
  const [merged, setMerged] = useState(appMerged)
  const [playing, setPlaying] = useState(false)
  const t = addDays(week0, day * 7)

  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => setDay((d) => { if (d >= weeks) { setPlaying(false); return d } return d + 1 }), 420)
    return () => clearInterval(id)
  }, [playing, weeks])
  const go = (p: Preset) => {
    setPreset(p)
    if (p === 'top') { setTilt(0); setRot(0); setExplode(0) }
    if (p === 'iso') { setTilt(58); setRot(-38); setExplode(55) }
    if (p === 'section') { setTilt(84); setRot(0); setExplode(100) }
  }

  const st = (s: string, e: string) => (t < s ? 'planned' : t <= e ? 'open' : 'done')
  const joint = { start: c.merged.start, end: c.merged.end }
  const gap = 46 * (1 + (explode / 100) * 2.4)
  const z = (depth: number) => -(depth * gap)
  const open = merged ? (st(joint.start, joint.end) === 'open' ? [{ deep: Math.max(...utils.map((u) => u.depth_m), 0.5), from: 0, to: 100, top: 10, h: 70 }] : [])
    : ms.filter((p) => st(p.start, p.planned_end) === 'open').map((p) => ({ deep: p.depth_m, from: extent.get(p.id)!.from, to: extent.get(p.id)!.to, top: p.utility === 'road' ? 10 : lane(p.utility) - 5, h: p.utility === 'road' ? 70 : 10 }))
  const cutsAt = (depth: number) => open.filter((o) => o.deep + 0.3 >= depth).map((o) => ({ l: o.from, w: Math.max(o.to - o.from, 3), top: o.top, h: o.h, bg: 'rgba(10,14,16,.84)', b: '1.5px dashed #F5C400' }))
  const surface = merged
    ? (st(joint.start, joint.end) === 'done' ? [{ l: 0, w: 100, top: 10, h: 70, bg: '#D3D6CE', b: `1.5px solid ${INK}` }] : [])
    : ms.map((p, i) => ({ p, i })).filter(({ p }) => st(p.start, p.planned_end) === 'done').map(({ p, i }) => ({
      l: extent.get(p.id)!.from, w: Math.max(extent.get(p.id)!.to - extent.get(p.id)!.from, 3), top: p.utility === 'road' ? 10 : lane(p.utility) - 5, h: p.utility === 'road' ? 70 : 10, bg: p.utility === 'road' ? '#BFC3BA' : PATCH[i % PATCH.length], b: `1.5px solid ${INK}`,
    }))
  const laid = (u: string) => (merged ? t >= joint.start : ms.some((p) => p.utility === u && p.start <= t))
  const sheets = [
    { key: 'surface', z: 0, bg: `repeating-linear-gradient(90deg, ${c.surface === 'cc' ? '#C9CCC4' : '#3A3F45'} 0 calc(5% - 1px), ${c.surface === 'cc' ? '#9EA19A' : '#2C3035'} calc(5% - 1px) 5%)`, border: `2px solid ${INK}`, label: `0.0 m  ${c.surface === 'cc' ? 'CONCRETE' : 'ASPHALT'} ROAD${ms[0].concreted_on ? `, LAID ${fmtDateY(ms[0].concreted_on).toUpperCase()}` : ''}`, rects: [...surface, ...cutsAt(0)] },
    { key: 'sub', z: z(0.3), bg: 'rgba(156,139,112,.55)', border: `1.5px solid ${INK}`, label: '−0.3 m  SUB-BASE', rects: cutsAt(0.3) },
    ...utils.map((u) => {
      const on = laid(u.utility), color = w.summary.agencies[u.agency].color
      return {
        key: u.utility, z: z(u.depth_m), bg: 'rgba(246,247,243,.38)', border: `1.5px dashed ${INK}`,
        label: `−${u.depth_m.toFixed(1)} m  ${SHORT_AGENCY[u.agency].toUpperCase()}${on ? '' : ' (PLANNED)'}`,
        rects: [{ l: 0, w: 100, top: lane(u.utility) - 1.5, h: u.utility === 'water' || u.utility === 'sewer' ? 5 : 3, bg: on ? color : 'transparent', b: on ? `1.5px solid ${INK}` : `1.5px dashed ${color}` }, ...cutsAt(u.depth_m)],
      }
    }),
  ].reverse()
  const cuts = merged ? (t >= joint.start ? 1 : 0) : ms.filter((p) => p.start <= t).length
  const paid = merged ? (t >= joint.start ? Math.max(...ms.map((p) => p.reinstate_inr)) : 0) : ms.filter((p) => p.start <= t).reduce((s, p) => s + p.reinstate_inr, 0)

  return (
    <div className="fixed inset-0 z-40 grid grid-cols-[minmax(0,1fr)_360px] anim-fade-in" role="dialog" aria-modal="true" aria-label={`Street lab: ${c.roads[0]}`}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}
      style={{ color: INK, backgroundColor: '#ECEFEA', backgroundImage: 'linear-gradient(rgba(27,42,51,.10) 1px, transparent 1px), linear-gradient(90deg, rgba(27,42,51,.10) 1px, transparent 1px), linear-gradient(rgba(27,42,51,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(27,42,51,.045) 1px, transparent 1px)', backgroundSize: '80px 80px, 80px 80px, 16px 16px, 16px 16px' }}>
      <div className="relative overflow-hidden border-r-[1.5px]" style={{ borderColor: INK }}>
        <div className="absolute left-7 top-6 z-10">
          <div className="font-mono text-[12px] tracking-[0.08em]">EXPLODED AXONOMETRIC · NOT TO SCALE · {preset === 'top' ? 'PLAN VIEW' : preset === 'section' ? 'SECTION' : 'ISOMETRIC'}</div>
          <h1 className="mt-1 text-[38px] font-bold leading-none">{c.roads[0]}: what lies underneath</h1>
        </div>
        <div className="absolute left-1/2 top-[54%] h-0 w-0">
          <div className="absolute" style={{ left: -300, top: -160, width: 600, height: 320, transformStyle: 'preserve-3d', transition: 'transform .7s cubic-bezier(.3,.7,.2,1)', transform: `rotateX(${tilt}deg) rotateZ(${rot}deg)` }}>
            {sheets.map((s) => (
              <div key={s.key} className="absolute inset-0 box-border" style={{ transform: `translateZ(${s.z}px)`, transition: 'transform .5s ease', background: s.bg, border: s.border }}>
                {s.rects.map((r, i) => <div key={i} className="absolute box-border" style={{ left: `${r.l}%`, width: `${r.w}%`, top: `${r.top}%`, height: `${r.h}%`, background: r.bg, border: r.b }} />)}
                <div className="absolute left-2 top-1.5 bg-[rgba(236,239,234,.85)] px-1.5 font-mono text-[11.5px] font-semibold">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="absolute bottom-6 left-7 grid grid-cols-4 border-[1.5px] bg-[#F6F7F3] font-mono text-[11.5px]" style={{ borderColor: INK }}>
          <div className="border-r-[1.5px] px-2.5 py-1.5" style={{ borderColor: INK }}>DRG DO-{c.id}</div>
          <div className="border-r-[1.5px] px-2.5 py-1.5" style={{ borderColor: INK }}>WARD {c.wards.join('/')}</div>
          <div className="border-r-[1.5px] px-2.5 py-1.5" style={{ borderColor: INK }}>WEEK OF {fmtDate(t).toUpperCase()}</div>
          <div className="px-2.5 py-1.5">PERMITS SIMULATED</div>
        </div>
      </div>

      <aside className="flex flex-col gap-4 overflow-y-auto bg-[rgba(246,247,243,.92)] px-6 py-6">
        <div className="flex items-start justify-between">
          <div>
            <div className="font-mono text-[11.5px]">STATUS</div>
            <div className="text-[32px] font-bold leading-tight">{cuts === 0 ? 'Not cut yet' : merged ? 'Cut once' : `Cut ${cuts} time${cuts > 1 ? 's' : ''}`}</div>
          </div>
          <button onClick={onClose} aria-label="Close street lab" className="border-[1.5px] p-1.5 hover:bg-[#1B2A33] hover:text-[#F6F7F3]" style={{ borderColor: INK }}><X size={16} /></button>
        </div>
        <p className="-mt-2 text-[14px] leading-snug">{open.length ? `${open.length} trench open this week. ` : 'No trench open this week. '}{merged ? 'One shared trench, deepest line first, one reinstatement.' : 'Each agency opens its own cut and leaves its own patch. Every patch settles at its own rate: next monsoon\'s potholes.'}</p>
        <div className="grid grid-cols-2 gap-px border-[1.5px] bg-[#1B2A33]" style={{ borderColor: INK }}>
          <div className="bg-[#F6F7F3] px-2.5 py-2"><div className="font-mono text-[10.5px]">RE-LAYING PAID</div><div className="text-[20px] font-bold num">{inr(paid)}</div></div>
          <div className="bg-[#F6F7F3] px-2.5 py-2"><div className="font-mono text-[10.5px]">PATCHES</div><div className="text-[20px] font-bold num">{merged ? Math.min(cuts, 1) : surface.length}</div></div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="font-mono text-[11.5px]">VIEW</div>
          <div className="flex flex-wrap gap-1.5">
            {(['top', 'iso', 'section'] as Preset[]).map((p) => (
              <button key={p} onClick={() => go(p)} aria-pressed={preset === p} className={`border-[1.5px] px-3 py-1.5 text-[13px] font-semibold ${preset === p ? 'bg-[#1B2A33] text-[#F6F7F3]' : 'hover:bg-[#1B2A33]/10'}`} style={{ borderColor: INK }}>{p === 'top' ? 'From above' : p === 'iso' ? 'Isometric' : 'Section'}</button>
            ))}
            <button onClick={() => setRot(rot - 45)} aria-label="Rotate left" className="border-[1.5px] px-2 hover:bg-[#1B2A33]/10" style={{ borderColor: INK }}><RotateCcw size={14} /></button>
            <button onClick={() => setRot(rot + 45)} aria-label="Rotate right" className="border-[1.5px] px-2 hover:bg-[#1B2A33]/10" style={{ borderColor: INK }}><RotateCw size={14} /></button>
          </div>
          <label className="flex flex-col gap-0.5 text-[13px] font-semibold">Tilt {tilt}°<input type="range" min={0} max={88} value={tilt} onChange={(e) => setTilt(+e.target.value)} className="accent-[#1B2A33]" /></label>
          <label className="flex flex-col gap-0.5 text-[13px] font-semibold">Pull the layers apart: {explode}%<input type="range" min={0} max={100} value={explode} onChange={(e) => setExplode(+e.target.value)} className="accent-[#1B2A33]" /></label>
        </div>

        <div className="flex flex-col gap-2">
          <div className="font-mono text-[11.5px]">TIME</div>
          <div className="flex items-center gap-2">
            <button onClick={() => { if (day >= weeks) setDay(0); setPlaying(!playing) }} className="flex items-center gap-1.5 border-[1.5px] px-2.5 py-1.5 text-[13px] font-semibold hover:bg-[#1B2A33]/10" style={{ borderColor: INK }}>{playing ? <Pause size={13} /> : <Play size={13} />}{playing ? 'Pause' : 'Play'}</button>
            <label className="flex flex-1 flex-col gap-0.5 text-[13px] font-semibold">Week of {fmtDateY(t)}<input type="range" min={0} max={weeks} value={day} onChange={(e) => setDay(+e.target.value)} className="accent-[#1B2A33]" /></label>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button onClick={() => setMerged(!merged)} aria-pressed={merged} className={`border-[1.5px] px-3 py-2 text-[13px] font-semibold ${merged ? 'bg-[#1B2A33] text-[#F6F7F3]' : 'hover:bg-[#1B2A33]/10'}`} style={{ borderColor: INK }}>{merged ? 'Show as planned' : 'Preview merged'}</button>
            <button onClick={() => { if (!appMerged) onMerge(); setMerged(true) }} disabled={appMerged} className="border-[1.5px] bg-[#F5C400] px-3 py-2 text-[13px] font-bold disabled:opacity-50" style={{ borderColor: INK }}>{appMerged ? 'Merged on the map' : 'Merge for real'}</button>
          </div>
        </div>

        <ul className="flex flex-col gap-1.5 text-[14px]">
          <li className="grid grid-cols-[26px_1fr_auto] items-center gap-2"><span className="h-2 border-[1.5px] bg-[#C9CCC4]" style={{ borderColor: INK }} /><span>Road surface + patches</span><span className="font-mono text-[11.5px]">0.0 m</span></li>
          {utils.map((u) => (
            <li key={u.utility} className="grid grid-cols-[26px_1fr_auto] items-center gap-2"><span className="h-2 border-[1.5px]" style={{ background: w.summary.agencies[u.agency].color, borderColor: INK }} /><span>{SHORT_AGENCY[u.agency]}</span><span className="font-mono text-[11.5px]">{u.depth_m} m</span></li>
          ))}
          <li className="grid grid-cols-[26px_1fr_auto] items-center gap-2"><span className="h-2 border-[1.5px] bg-[rgba(10,14,16,.84)]" style={{ borderColor: INK }} /><span>Open trench</span><span className="font-mono text-[11.5px]">now</span></li>
        </ul>
        <p className="font-mono text-[10.5px] leading-snug opacity-80">Depths are typical for each utility. Positions along the road come from the permits' real OpenStreetMap segments.</p>
      </aside>
    </div>
  )
}
