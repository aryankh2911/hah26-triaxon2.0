import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, daysBetween, fmtDate, fmtDateY, openOn, World } from "./data";

const END = "2027-09-30";
const M = { l: 250, r: 24, t: 18, b: 26 };

interface Props { w: World; date: string; setDate: (d: string) => void; merged: Set<string> }

export default function Timeline({ w, date, setDate, merged }: Props) {
  const S = w.summary;
  const start = S.season_start;
  const n = daysBetween(start, END);
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ W: 1200, H: 150 });
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ W: e.contentRect.width, H: e.contentRect.height }));
    if (svg.current) ro.observe(svg.current);
    return () => ro.disconnect();
  }, []);

  // km of trench open each day, before and after merges (merged clusters become one window, longest member length)
  const series = useMemo(() => {
    const mergedC = w.clusters.filter((c) => merged.has(c.id));
    const inMerged = new Set(mergedC.flatMap((c) => c.members));
    const out: { day: string; km: number }[] = [];
    for (let i = 0; i <= n; i += 2) {
      const day = addDays(start, i);
      let m = 0;
      for (const p of w.current) if (!inMerged.has(p.id) && openOn(p, day)) m += p.length_m;
      for (const c of mergedC) if (c.merged.start <= day && day <= c.merged.end) m += Math.max(...c.members.map((id) => w.byId.get(id)!.length_m));
      out.push({ day, km: m / 1000 });
    }
    return out;
  }, [w, merged, n, start]);

  const { W, H } = size;
  const iw = Math.max(W - M.l - M.r, 100), ih = Math.max(H - M.t - M.b, 40);
  const x = (day: string) => M.l + (daysBetween(start, day) / n) * iw;
  const max = Math.max(4, ...series.map((s) => s.km));
  const y = (km: number) => M.t + ih - (km / max) * ih;
  const area = `M${x(series[0].day)},${y(0)} ` + series.map((s) => `L${x(s.day)},${y(s.km)}`).join(" ") + ` L${x(series[series.length - 1].day)},${y(0)} Z`;
  const line = series.map((s, i) => `${i ? "L" : "M"}${x(s.day)},${y(s.km)}`).join(" ");
  const toDate = (px: number) => addDays(start, Math.round(Math.min(Math.max((px - M.l) / iw, 0), 1) * n));

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const next = addDays(date, 3);
      if (next > END) { setPlaying(false); return; }
      setDate(next);
    }, 60);
    return () => clearInterval(id);
  }, [playing, date, setDate]);

  const drag = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    if (e.buttons === 1) setDate(toDate(e.clientX - r.left));
    setHoverX(e.clientX - r.left);
  };
  const first = new Date(start + "T00:00:00Z");
  const months = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1)).toISOString().slice(0, 10));
  const hv = hoverX !== null && hoverX >= M.l ? series[Math.round(((hoverX - M.l) / iw) * (series.length - 1))] : null;
  const cur = series[Math.round((daysBetween(start, date) / n) * (series.length - 1))];

  return (
    <div className="timewrap">
      <div className="tl-controls">
        <button onClick={() => { if (date >= END) setDate(start); setPlaying(!playing); }} aria-pressed={playing}>{playing ? "Pause" : "Play season"}</button>
        <div>
          <div className="date">{fmtDateY(date)}</div>
          <div style={{ color: "var(--mist)", fontSize: 14 }}>{cur?.km.toFixed(1)} km of trench open</div>
        </div>
      </div>
      <svg ref={svg} className="timeline" role="slider" aria-label="Season date" aria-valuetext={fmtDateY(date)} tabIndex={0}
        aria-valuemin={0} aria-valuemax={n} aria-valuenow={daysBetween(start, date)}
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); setPlaying(false); const r = svg.current!.getBoundingClientRect(); setDate(toDate(e.clientX - r.left)); }}
        onPointerMove={drag} onPointerLeave={() => setHoverX(null)}
        onKeyDown={(e) => { if (e.key === "ArrowRight") setDate(addDays(date, 7)); if (e.key === "ArrowLeft") setDate(addDays(date, -7)); }}>
        <rect x={x(S.cutoff)} y={M.t} width={x(END) - x(S.cutoff)} height={ih} fill="#164a68" opacity={0.55} />
        <text x={x(S.cutoff) + 8} y={M.t + 16} fill="#8fd0f2" style={{ font: "600 13px var(--body)" }}>Monsoon</text>
        <path d={area} fill="#f18a59" opacity={0.22} />
        <path d={line} fill="none" stroke="#f18a59" strokeWidth={2} />
        <line x1={M.l} x2={M.l + iw} y1={y(0)} y2={y(0)} stroke="#2a4051" />
        <g className="axis">
          {months.map((m) => <text key={m} x={x(m) + 3} y={H - 8}>{fmtDate(m).split(" ")[1]}</text>)}
          <text x={M.l + iw - 4} y={y(max) - 4} textAnchor="end">{max.toFixed(0)} km</text>
        </g>
        {[[S.as_of, "Today", "#e4ecef"], [S.freeze, "Freeze", "#fbb315"], [S.cutoff, "31 May", "#fbb315"]].map(([d, l, c]) => (
          <g key={l} className="mark">
            <line x1={x(d)} x2={x(d)} y1={M.t} y2={y(0)} stroke={c} strokeDasharray={l === "Today" ? "2 3" : undefined} strokeWidth={l === "31 May" ? 2 : 1} />
            <text x={x(d) + 4} y={y(0) - 6} fill={c}>{l}</text>
          </g>
        ))}
        <line x1={x(date)} x2={x(date)} y1={M.t - 6} y2={y(0) + 4} stroke="#dce3e0" strokeWidth={3} />
        <circle cx={x(date)} cy={y(cur?.km ?? 0)} r={5} fill="#dce3e0" stroke="#0e1b26" strokeWidth={2} />
        {hv && (
          <g pointerEvents="none">
            <line x1={x(hv.day)} x2={x(hv.day)} y1={M.t} y2={y(0)} stroke="#93a8b6" strokeDasharray="1 3" />
            <rect x={Math.min(x(hv.day) + 8, W - 150)} y={M.t} width={140} height={40} rx={3} fill="#152431" stroke="#2a4051" />
            <text x={Math.min(x(hv.day) + 16, W - 142)} y={M.t + 17} fill="#e4ecef" style={{ font: "600 13px var(--body)" }}>{fmtDateY(hv.day)}</text>
            <text x={Math.min(x(hv.day) + 16, W - 142)} y={M.t + 33} fill="#93a8b6" style={{ font: "400 13px var(--body)" }}>{hv.km.toFixed(1)} km open</text>
          </g>
        )}
      </svg>
    </div>
  );
}
