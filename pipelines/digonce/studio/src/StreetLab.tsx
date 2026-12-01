// Street lab: one clash road seen from above, cut through, or in 3D. A week slider replays the season;
// "Merge" swaps the separate digs for one shared trench.
import { useEffect, useMemo, useState } from "react";
import { addDays, AgencyId, Cluster, daysBetween, fmtDate, fmtDateY, inr, LngLat, Permit, SHORT_AGENCY, World } from "./data";
import { ORBIT_STEP, OrbitView } from "./XRay";

type View = "plan" | "section" | "orbit";
const LANE_ORDER = ["telecom", "gas", "power", "water", "sewer", "metro"];
const PATCH = ["#5d6560", "#7c837e", "#4f5652", "#8c938e", "#69706b", "#454c48"];
const MAX_DEPTH = 2.8;

interface Strip { id: string; p: Permit | null; from: number; to: number; lane: number; label: string; color: string; start: string; end: string; road: boolean; cost: number }

/** Offsets of each member along the stretch, in % (projection on the stretch's main axis). */
function alongStretch(ps: Permit[]): Map<string, [number, number]> {
  const pts = ps.flatMap((p) => p.paths.flat());
  const lat0 = pts.reduce((s, q) => s + q[1], 0) / pts.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xy = (q: LngLat) => [q[0] * k * 111_320, q[1] * 110_540];
  let a = xy(pts[0]), b = xy(pts[0]), best = -1;
  // the two points farthest apart give the axis (fine for a road stretch)
  for (let i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 60))) for (let j = 0; j < pts.length; j += Math.max(1, Math.floor(pts.length / 60))) {
    const p = xy(pts[i]), q = xy(pts[j]), dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
    if (dd > best) { best = dd; a = p; b = q; }
  }
  const L = Math.sqrt(best) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
  const out = new Map<string, [number, number]>();
  for (const p of ps) {
    const ts = p.paths.flat().map((q) => { const v = xy(q); return ((v[0] - a[0]) * ux + (v[1] - a[1]) * uy) / L * 100; });
    out.set(p.id, [Math.max(0, Math.min(...ts)), Math.min(100, Math.max(...ts))]);
  }
  return out;
}

export default function StreetLab({ w, c, onClose }: { w: World; c: Cluster; onClose: () => void }) {
  const [view, setView] = useState<View>("plan");
  const [merged, setMerged] = useState(false);
  const [run, setRun] = useState(0);
  const [orbitT, setOrbitT] = useState(0);
  const members = useMemo(() => c.members.map((id) => w.byId.get(id)!).sort((a, b) => a.start.localeCompare(b.start)), [w, c]);
  const span = useMemo(() => alongStretch(members), [members]);
  const utilities = LANE_ORDER.filter((u) => members.some((p) => p.utility === u));
  const laneOf = (u: string) => utilities.indexOf(u);

  // weekly timeline covering every dig and the merged window
  const t0 = addDays([...members.map((p) => p.start), c.merged.start].sort()[0], -14);
  const tEnd = addDays([...members.map((p) => p.planned_end), c.merged.end].sort().pop()!, 21);
  const weeks = Math.ceil(daysBetween(t0, tEnd) / 7);
  const [week, setWeek] = useState(Math.min(weeks, Math.ceil(daysBetween(t0, members[0].start) / 7) + 3));
  const [playing, setPlaying] = useState(false);
  const t = addDays(t0, week * 7);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setWeek((x) => { if (x >= weeks) { setPlaying(false); return x; } return x + 1; }), 420);
    return () => clearInterval(id);
  }, [playing, weeks]);

  const strips: Strip[] = merged
    ? [{ id: "joint", p: null, from: 0, to: 100, lane: -1, label: "One shared trench", color: "#dce3e0", start: c.merged.start, end: c.merged.end, road: false,
        cost: members.reduce((s, p) => s + p.reinstate_inr, 0) - c.savings_inr }]
    : members.map((p) => ({ id: p.id, p, from: span.get(p.id)![0], to: span.get(p.id)![1], lane: p.utility === "road" ? -2 : laneOf(p.utility),
        label: SHORT_AGENCY[p.agency], color: w.summary.agencies[p.agency as AgencyId].color, start: p.start, end: p.planned_end, road: p.utility === "road", cost: p.reinstate_inr }));
  const stateOf = (s: Strip) => (t < s.start ? "planned" : t <= s.end ? "open" : "done");
  const started = strips.filter((s) => s.start <= t);
  const open = strips.filter((s) => stateOf(s) === "open");
  const paid = started.reduce((a, s) => a + s.cost, 0);
  const daysDug = started.reduce((a, s) => a + Math.max(0, daysBetween(s.start, t < s.end ? t : s.end)), 0);
  const nLanes = Math.max(utilities.length, 1);
  const laneTop = (i: number) => 16 + (i + 0.5) * (68 / nLanes) - 34 / nLanes * 0.55;
  const laneH = (68 / nLanes) * 0.55;
  const cc = c.surface === "cc";
  const orbitStep = Math.min(members.length, Math.floor(orbitT / ORBIT_STEP) + (orbitT > 0.2 ? 1 : 0));

  // section: lines in the ground by this date (merged: all go in when the shared trench opens)
  const laid = (merged ? (t >= c.merged.start ? members : []) : members.filter((p) => p.start <= t)).filter((p) => p.utility !== "road");
  const laidUtil = [...new Map(laid.map((p) => [p.utility, p])).values()];
  const xOf = (u: string) => 12 + (laneOf(u) + 0.5) * (76 / nLanes);
  const ledger = (w.summary.ledger_by_cluster?.[c.id] ?? []) as { utility: string; agency: string; depth_m: number; year: number }[];

  return (
    <div className="xray" role="dialog" aria-label={`Street lab: ${c.roads[0]}`}>
      <div style={{ position: "relative", display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div className="lab-bar">
          <button className="btn-quiet" onClick={onClose}>Back to the map</button>
          <div className="seg" role="group" aria-label="View">
            <button aria-pressed={view === "plan"} onClick={() => setView("plan")}>From above</button>
            <button aria-pressed={view === "section"} onClick={() => setView("section")}>Cut-through</button>
            <button aria-pressed={view === "orbit"} onClick={() => { setView("orbit"); setRun((r) => r + 1); }}>3D orbit</button>
          </div>
          <div className="seg" role="group" aria-label="Plan">
            <button aria-pressed={!merged} onClick={() => setMerged(false)}>As planned</button>
            <button aria-pressed={merged} onClick={() => setMerged(true)}>Merged</button>
          </div>
        </div>

        {view === "orbit" ? (
          <div style={{ flex: 1, minHeight: 0, position: "relative" }}>
            <OrbitView w={w} c={c} merged={merged} run={run} onT={setOrbitT} />
            <p className="lab-hint">Drag to orbit · scroll to zoom · the cuts replay on their own</p>
          </div>
        ) : (
          <div className="lab-stage">
            {view === "plan" ? (
              <div className="lab-plan" style={{ background: cc ? "#a9b1ae" : "#2c3338" }} role="img"
                aria-label={`Top view of ${c.roads[0]}: ${open.length} trenches open in the week of ${fmtDateY(t)}`}>
                <div className="lab-foot" style={{ top: 0 }} />
                <div className="lab-foot" style={{ bottom: 0 }} />
                {cc && <div className="lab-joints" />}
                <div className="lab-centre" />
                {strips.map((s, i) => {
                  const st = stateOf(s);
                  const top = s.lane === -1 ? 16 : s.lane === -2 ? 14 : laneTop(s.lane);
                  const h = s.lane === -1 ? 68 : s.lane === -2 ? 72 : laneH;
                  const hatch = s.lane === -1 ? "repeating-linear-gradient(45deg,#fbb315 0 8px,#0b141b 8px 12px)" : `repeating-linear-gradient(45deg,${s.color} 0 7px,#0b141b 7px 10px)`;
                  const bg = st === "open" ? hatch : st === "done" ? (s.lane === -1 ? (cc ? "#cdd4d1" : "#3a4247") : s.road ? "rgba(220,227,224,.35)" : PATCH[i % PATCH.length]) : "transparent";
                  return (
                    <div key={s.id} className="lab-strip" title={`${s.label} · ${fmtDate(s.start)}–${fmtDate(s.end)}`}
                      style={{ left: `${s.from}%`, width: `${Math.max(s.to - s.from, 1.5)}%`, top: `${top}%`, height: `${h}%`, background: bg,
                        border: st === "planned" ? `2px dashed ${s.color}` : "2px solid #0b141b", opacity: st === "planned" ? 0.75 : 1, zIndex: s.road ? 0 : 1 }} />
                  );
                })}
                <span className="lab-tag" style={{ left: 10, bottom: 4 }}>Footpath</span>
                <span className="lab-tag" style={{ right: 10, top: 2 }}>{Math.round(c.trench_m / Math.max(members.length, 1))} m stretch · not to scale across</span>
              </div>
            ) : (
              <div className="lab-section" role="img" aria-label={`Cross-section of ${c.roads[0]} with ${laidUtil.length} lines laid by ${fmtDateY(t)}`}>
                <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: "8%", background: cc ? "#b9c1bf" : "#2c3338", borderBottom: "2px solid #0b141b" }} />
                <div style={{ position: "absolute", left: 0, right: 0, top: "8%", height: "12%", background: "#7a6d58" }} />
                {(merged ? (stateOf(strips[0]) === "open" ? [{ x: 10, wdt: 80, d: Math.max(...members.map((p) => p.depth_m)) }] : [])
                  : open.filter((s) => s.p && !s.road).map((s) => ({ x: xOf(s.p!.utility) - 4, wdt: 8, d: s.p!.depth_m }))).map((k, i) => (
                  <div key={i} className="lab-cut" style={{ left: `${k.x}%`, width: `${k.wdt}%`, height: `${((k.d + 0.3) / MAX_DEPTH) * 100}%` }} />
                ))}
                {ledger.map((l, i) => (
                  <div key={`l${i}`} className="lab-known" style={{ left: `${4 + i * 4}%`, top: `${(l.depth_m / MAX_DEPTH) * 100}%` }} title={`Known line: ${l.agency} ${l.utility}, ${l.depth_m} m, laid ${l.year}`} />
                ))}
                {laidUtil.map((p) => {
                  const d = p.utility === "water" ? 26 : p.utility === "sewer" ? 30 : p.utility === "metro" ? 28 : p.utility === "gas" ? 16 : 13;
                  return (
                    <div key={p.utility}>
                      <div className="lab-pipe" style={{ left: `calc(${xOf(p.utility)}% - ${d / 2}px)`, top: `calc(${(p.depth_m / MAX_DEPTH) * 100}% - ${d / 2}px)`, width: d, height: d, background: w.summary.agencies[p.agency as AgencyId].color }} />
                      <span className="lab-pipelabel" style={{ left: `calc(${xOf(p.utility)}% + ${d / 2 + 6}px)`, top: `calc(${(p.depth_m / MAX_DEPTH) * 100}% - 9px)` }}>{SHORT_AGENCY[p.agency]} · {p.depth_m} m</span>
                    </div>
                  );
                })}
                {[0.5, 1, 1.5, 2, 2.5].map((m) => <span key={m} className="lab-tick" style={{ top: `calc(${(m / MAX_DEPTH) * 100}% - 8px)` }}>{m} m</span>)}
              </div>
            )}
            <div className="lab-controls">
              <button className="btn-quiet" onClick={() => { if (week >= weeks) setWeek(0); setPlaying(!playing); }} aria-pressed={playing}>{playing ? "Pause" : "Play season"}</button>
              <label className="lab-slider">
                <span>Week of {fmtDateY(t)}</span>
                <input type="range" min={0} max={weeks} value={week} onChange={(e) => { setPlaying(false); setWeek(+e.target.value); }} />
              </label>
            </div>
            <ul className="lab-rows">
              {strips.map((s) => {
                const st = stateOf(s);
                return (
                  <li key={s.id} className={st}>
                    <span className="sw" style={{ background: s.color }} />
                    <span><b>{s.label}</b> · {fmtDate(s.start)}–{fmtDate(s.end)}{s.p ? ` · ${s.p.contractor}` : ""}</span>
                    <span className="st">{st === "open" ? "Open" : st === "done" ? "Patched" : "Planned"}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <div className="side">
        <h2 style={{ font: "700 34px/1 var(--display)" }}>{c.roads[0]}</h2>
        <p className="lead">{c.wards.join(", ")} ward · {c.trench_m.toLocaleString("en-IN")} m of trench across {c.members.length} permits · simulated</p>
        {view === "orbit" ? (
          <>
            <div className="xstep">{merged ? "Dug once" : `Cut ${orbitStep} of ${members.length}`}</div>
            <p className="lead">{merged ? "Lines go in deepest first, then one reinstatement." : "Each agency opens its own trench, lays one line and patches the road."}</p>
          </>
        ) : (
          <>
            <div className="xstep">{merged ? (started.length ? "Dug once" : "Not started") : `Cut ${started.length} of ${strips.length}`}</div>
            <p className="lead">{merged ? `${c.merged.duration_d} days from ${fmtDateY(c.merged.start)}.` : open.length ? `${open.length} trench${open.length > 1 ? "es" : ""} open this week.` : started.length === strips.length ? "The road is now a quilt of patches. Each one settles at its own rate." : "Nothing open this week."}</p>
            <div className="facts">
              <div className="fact"><div className="v" style={{ color: merged ? "var(--concrete)" : "var(--serious)" }}>{inr(paid)}</div><div className="k">re-laying paid so far</div></div>
              <div className="fact"><div className="v">{daysDug}</div><div className="k">days of digging so far</div></div>
            </div>
          </>
        )}
        {merged && (
          <div className="facts">
            <div className="fact"><div className="v" style={{ color: "var(--concrete)" }}>{inr(c.savings_inr)}</div><div className="k">not spent re-laying the road</div></div>
            <div className="fact"><div className="v">{Math.round(c.merged.p_open_cutoff * 100)}%</div><div className="k">chance open on 31 May (was {Math.round(c.p_open_cutoff_now * 100)}%)</div></div>
          </div>
        )}
        {c.spare_ducts && (
          <div className="finding"><span className="ic info">i</span><div><b>Lay spare ducts while it's open</b>
            <p>{c.spare_ducts.ducts} empty ducts in the shared trench would carry the {c.spare_ducts.future_digs} telecom and power digs planned here in the next two seasons. Saves about {inr(c.spare_ducts.savings_inr)}.</p></div></div>
        )}
        {ledger.length > 0 && (
          <div className="finding"><span className="ic warn">!</span><div><b>{ledger.length} known line{ledger.length > 1 ? "s" : ""} already under this road</b>
            <p>{ledger.map((l) => `${l.agency} ${l.utility} ${l.depth_m} m (${l.year})`).join(" · ")}. Shown as rings in the cut-through.</p></div></div>
        )}
        {view === "orbit" && <div className="actions"><button className="btn-quiet" onClick={() => setRun((r) => r + 1)}>Replay</button></div>}
        <p style={{ color: "var(--mist)", fontSize: 14 }}>Positions along the road come from the permits' real OSM segments. Lane positions across the road and depths are typical values.</p>
      </div>
    </div>
  );
}
