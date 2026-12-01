import { useCallback, useEffect, useMemo, useState } from "react";
import { AgencyId, inr, loadWorld, num, Permit, Road, World } from "./data";
import Intro from "./Intro";
import { buildClusters, rescore, sameRoadStretch } from "./logic";
import MapView, { Mode } from "./MapView";
import { CheckTab, ClashesTab, MonsoonTab, PeopleTab, Receipt } from "./Panels";
import Timeline from "./Timeline";
import StreetLab from "./StreetLab";

const TABS: [Mode, string][] = [["clashes", "Clashes"], ["check", "Before you sign"], ["people", "Who pays"], ["monsoon", "Monsoon"]];
const DEPTH_ORDER: AgencyId[] = ["telecom", "mgl", "aeml", "bmc_hyd", "bmc_swd", "mmrda"];

export default function App() {
  const [w, setW] = useState<World | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const reduced = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const [stage, setStage] = useState<"intro" | "app">(location.hash === "#app" ? "app" : "intro");
  useEffect(() => { loadWorld().then(setW).catch((e) => setErr(String(e.message ?? e))); }, []);

  if (err) return <div className="pbody" style={{ maxWidth: 640, margin: "10vh auto" }}><h2>The data didn't load</h2><p className="lead">{err}</p></div>;
  if (!w) return <div className="pbody" style={{ margin: "40vh auto", textAlign: "center", color: "var(--mist)" }}>Loading the season…</div>;
  return (
    <>
      {stage === "app" && <Dashboard w={w} onReplay={() => setStage("intro")} />}
      {stage === "intro" && <Intro w={w} reduced={reduced} onEnter={() => { setStage("app"); history.replaceState(null, "", "#app"); }} />}
    </>
  );
}

function Dashboard({ w, onReplay }: { w: World; onReplay: () => void }) {
  const S = w.summary;
  const [mode, setMode] = useState<Mode>("clashes");
  const [date, setDate] = useState(S.as_of);
  const [distance, setDistance] = useState<50 | 100>(50);
  const [windowD, setWindowD] = useState(90);
  const [merged, setMerged] = useState<Set<string>>(new Set());
  const [selCluster, setSelCluster] = useState<string | null>(null);
  const [selPermit, setSelPermit] = useState<string | null>(null);
  const [checkRoads, setCheckRoads] = useState<Road[]>([]);
  const [xray, setXray] = useState(false);

  const clusters = useMemo(() => buildClusters(w, distance, windowD), [w, distance, windowD]);
  useEffect(() => { setMerged(new Set()); setSelCluster(null); }, [distance, windowD]);
  const clusterOf = useMemo(() => new Map(clusters.flatMap((c) => c.members.map((m) => [m, c.id] as [string, string]))), [clusters]);
  const mergedClusters = useMemo(() => clusters.filter((c) => merged.has(c.id)), [clusters, merged]);
  const scores = useMemo(() => rescore(w, mergedClusters.filter((c) => !c.approx)), [w, mergedClusters]);
  const cluster = clusters.find((c) => c.id === selCluster) ?? null;

  const total = clusters.reduce((s, c) => s + c.savings_inr, 0);
  const low = clusters.reduce((s, c) => s + c.savings_low_inr, 0), high = clusters.reduce((s, c) => s + c.savings_high_inr, 0);
  const recovered = mergedClusters.reduce((s, c) => s + c.savings_inr, 0);
  const daysTotal = clusters.reduce((s, c) => s + c.closure_days_saved, 0);
  const daysBack = mergedClusters.reduce((s, c) => s + c.closure_days_saved, 0);
  const openBefore = S.kpis.expected_open_on_cutoff;
  const openAfter = openBefore - mergedClusters.reduce((s, c) => s + c.members.reduce((t, id) => t + w.byId.get(id)!.p_open_cutoff, 0) - c.merged.p_open_cutoff, 0);
  const redig = w.current.filter((p) => p.redig_new_road && !mergedClusters.some((c) => c.members.includes(p.id))).length;

  const toggleMerge = useCallback((id: string) => setMerged((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; }), []);
  const pickPermit = (p: Permit) => {
    setSelPermit(p.id);
    const cid = clusterOf.get(p.id);
    if ((mode === "clashes" || mode === "monsoon") && cid) { setMode("clashes"); setSelCluster(cid); }
    else if (mode !== "people") setMode("people");
  };
  const mergeAll = () => setMerged(new Set(clusters.map((c) => c.id)));

  return (
    <div className="shell entering">
      <header className="band">
        <div className="brand">The Invisible Bill <span>· Dig once</span></div>
        <span className="sim">Simulated permits on real Mumbai roads · K-East, H-East, L</span>
        <div className="countdown"><b>{S.days_to_cutoff}</b> days until roads must be ready for the monsoon</div>
        <button className="btn-quiet" style={{ padding: "4px 12px" }} onClick={onReplay}>Replay intro</button>
      </header>

      <aside className="rail" aria-label="Season totals and clash rules">
        <div className="kpi">
          <div className={`v${recovered > 0 ? " concrete" : ""}`}>{inr(recovered > 0 ? total - recovered : total)}</div>
          <div className="k">{recovered > 0 ? "still to be wasted on re-digging" : `spent re-laying roads that were just dug (${inr(low)}–${inr(high).replace("₹", "")})`}</div>
          {recovered > 0 && <div className="delta">{inr(recovered)} recovered by merging</div>}
        </div>
        <div className="kpi">
          <div className="v">{num(daysTotal - daysBack)}</div>
          <div className="k">road-closure days that merging would avoid</div>
          {daysBack > 0 && <div className="delta">{num(daysBack)} days given back</div>}
        </div>
        <div className="kpi">
          <div className="v flood">{Math.round(openAfter)}</div>
          <div className="k">digs likely still open on 31 May{openAfter < openBefore - 0.5 ? ` (was ${Math.round(openBefore)})` : ""}</div>
        </div>
        <div className="kpi hazard">
          <div className="v">{redig}</div>
          <div className="k">digs into roads concreted in the last 12 months</div>
        </div>
        <div className="actions" style={{ marginTop: 16 }}>
          <button className="btn-merge" onClick={mergeAll} disabled={merged.size === clusters.length}>Merge every clash</button>
          {merged.size > 0 && <button className="btn-quiet" onClick={() => setMerged(new Set())}>Reset</button>}
        </div>

        <h3>Clash rules</h3>
        <div className="slider">
          <div className="row"><span>Distance</span><span>{distance} m</span></div>
          <div className="seg" role="group" aria-label="Clash distance">
            {[50, 100].map((v) => <button key={v} aria-pressed={distance === v} onClick={() => setDistance(v as 50 | 100)}>{v} m</button>)}
          </div>
        </div>
        <label className="slider">
          <div className="row"><span>Window between digs</span><span>{windowD} days</span></div>
          <input type="range" min={30} max={180} step={15} value={windowD} onChange={(e) => setWindowD(+e.target.value)} />
        </label>

        <h3>Who digs, and how deep</h3>
        <div className="legend">
          {DEPTH_ORDER.map((a) => (
            <div key={a}><span className="sw" style={{ background: S.agencies[a].color }} />{S.agencies[a].name.split(" (")[0]} <span style={{ color: "var(--mist)" }}>· {S.agencies[a].depth_m} m</span></div>
          ))}
        </div>
        <p style={{ color: "var(--mist)", fontSize: 14, marginTop: 18 }}>Rates: BMC draft trench policy 2023. Roads and places: OpenStreetMap. Air: Open-Meteo. L-ward road list: BMC tender AE-138. Permits are simulated.</p>
      </aside>

      <MapView w={w} mode={mode} date={date} merged={merged} selectedCluster={selCluster} selectedPermit={selPermit}
        checkRoads={checkRoads} scores={scores} clusterOf={clusterOf}
        onPickPermit={pickPermit} onPickRoad={(r) => setCheckRoads(sameRoadStretch(w, r))} onEmpty={() => { if (mode === "check") return; setSelPermit(null); }} />

      <section className="panel" aria-label="Details">
        <div className="tabs" role="tablist">
          {TABS.map(([m, l]) => <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); if (m !== "clashes") setSelCluster(null); }}>{l}</button>)}
        </div>
        {mode === "clashes" && (cluster
          ? <Receipt w={w} c={cluster} merged={merged.has(cluster.id)} onMerge={() => toggleMerge(cluster.id)} onXray={() => setXray(true)} onBack={() => setSelCluster(null)} />
          : <ClashesTab w={w} clusters={clusters} merged={merged} selected={selCluster} onSelect={setSelCluster} />)}
        {mode === "check" && <CheckTab w={w} roads={checkRoads} windowD={windowD} />}
        {mode === "people" && <PeopleTab w={w} permit={selPermit ? w.byId.get(selPermit) ?? null : null} onPick={(p) => setSelPermit(p.id)} />}
        {mode === "monsoon" && <MonsoonTab w={w} onPick={(p) => { setSelPermit(p.id); setMode("people"); }} />}
      </section>

      <Timeline w={w} date={date} setDate={setDate} merged={merged} />
      {xray && cluster && <StreetLab w={w} c={cluster} onClose={() => setXray(false)} />}
    </div>
  );
}
