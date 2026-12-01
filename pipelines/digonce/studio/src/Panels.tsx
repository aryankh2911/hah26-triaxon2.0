import { useMemo, useState } from "react";
import { AgencyId, Cluster, fmtDate, fmtDateY, inr, num, Permit, Road, SHORT_AGENCY, World } from "./data";
import { checkPermit, ClusterView, Lang, notice } from "./logic";

const Dots = ({ w, agencies }: { w: World; agencies: AgencyId[] }) => (
  <span className="dots" aria-hidden="true">{agencies.map((a) => <i key={a} style={{ background: w.summary.agencies[a].color }} />)}</span>
);

// --------------------------------------------------------------------------- clashes + receipt
export function ClashesTab({ w, clusters, merged, selected, onSelect }: {
  w: World; clusters: ClusterView[]; merged: Set<string>; selected: string | null; onSelect: (id: string) => void;
}) {
  void selected;
  const total = clusters.reduce((s, c) => s + c.savings_inr, 0);
  const done = clusters.filter((c) => merged.has(c.id)).reduce((s, c) => s + c.savings_inr, 0);
  return (
    <div className="pbody">
      <h2>Clashes this season</h2>
      <p className="lead">{clusters.length} stretches where two or more agencies dig the same road within the window. {done > 0 ? `${inr(done)} of ${inr(total)} recovered by merging so far.` : "Pick one to see its bill."}</p>
      <ul className="clist">
        {clusters.map((c) => (
          <li key={c.id} className={merged.has(c.id) ? "merged" : ""}>
            <button onClick={() => onSelect(c.id)}>
              <span className="road">{c.roads[0]}{c.redig_new_road && <span className="flag"><i aria-hidden="true" />new road</span>}</span>
              <span className="meta"><Dots w={w} agencies={c.agencies} />{c.members.length} digs in {c.span_days + 1} days · {c.wards.join(", ")}{merged.has(c.id) ? " · merged" : ""}</span>
              <span className="amt">{inr(c.savings_inr)}</span>
            </button>
          </li>
        ))}
      </ul>
      {clusters.some((c) => c.approx) && <p className="lead" style={{ marginTop: 12 }}>With custom clash rules, savings are estimates from overlap lengths.</p>}
    </div>
  );
}

export function Receipt({ w, c, merged, onMerge, onXray, onBack }: {
  w: World; c: ClusterView; merged: boolean; onMerge: () => void; onXray: () => void; onBack: () => void;
}) {
  const [lang, setLang] = useState<Lang | null>(null);
  const ms = c.members.map((id) => w.byId.get(id)!).sort((a, b) => a.start.localeCompare(b.start));
  const paid = ms.reduce((s, p) => s + p.reinstate_inr, 0);
  const shopDays = ms.reduce((s, p) => s + p.shop_days, 0);
  const days = ms.reduce((s, p) => s + p.duration_d, 0);
  const n = notice(lang ?? "en", c, w, merged);
  return (
    <div className="pbody">
      <button className="btn-quiet" onClick={onBack} style={{ marginBottom: 14 }}>All clashes</button>
      <div className="receipt-wrap" key={c.id}>
        <div className="receipt" aria-label="The invisible bill">
          <div className="rh"><b>THE INVISIBLE BILL</b>{c.roads[0].toUpperCase()} · {c.wards.join("/")} WARD<br />SEASON 2026–27 · SIMULATED PERMITS</div>
          {ms.map((p) => (
            <div key={p.id}>
              <div className="line"><span className="sw" style={{ background: w.summary.agencies[p.agency].color }} /><span className="lbl">{fmtDate(p.start)} {SHORT_AGENCY[p.agency]}</span><span>{inr(p.reinstate_inr)}</span></div>
              <div className="sub">{p.id} · {p.length_m} m · {p.duration_d} days{p.approval === "deemed" ? " · deemed approval" : ""}</div>
            </div>
          ))}
          <hr />
          <div className="line"><span /><span className="lbl">Road reinstated</span><span>{ms.length}×</span></div>
          <div className="line"><span /><span className="lbl">Days of digging</span><span>{days}</span></div>
          <div className="line"><span /><span className="lbl">Shop-days lost</span><span>{num(shopDays)}</span></div>
          {ms[0].concreted_on && <div className="line"><span /><span className="lbl">Concreted on</span><span>{fmtDateY(ms[0].concreted_on)}</span></div>}
          <hr />
          <div className="tot"><span>PAID</span><span>{inr(paid)}</span></div>
          <div className="tot" style={{ fontSize: 15, fontWeight: 400 }}><span>of which avoidable</span><span>{inr(c.savings_low_inr)}–{inr(c.savings_high_inr).replace("₹", "")}</span></div>
          {c.p_open_cutoff_now >= 0.5 && <div className="warn">{Math.round(c.p_open_cutoff_now * 100)}% CHANCE A TRENCH IS STILL OPEN ON 31 MAY</div>}
          {merged && <div className="stamp">MERGED</div>}
        </div>
      </div>
      <div className="actions">
        <button className="btn-merge" aria-pressed={merged} onClick={onMerge}>{merged ? "Undo merge" : "Merge these digs"}</button>
        <button className="btn-quiet" onClick={onXray}>Open the street lab</button>
        <button className="btn-quiet" onClick={() => setLang(lang ? null : "en")}>{lang ? "Hide notice" : "Resident notice"}</button>
      </div>
      {merged && (
        <>
          <h3 style={{ font: "600 17px var(--body)", margin: "4px 0 6px" }}>The merged plan</h3>
          <p className="lead">One window, {fmtDateY(c.merged.start)} to {fmtDateY(c.merged.end)} ({c.merged.duration_d} days). Deepest line first, road surface last.</p>
          <ol className="plan">{c.merged.order.map((id) => { const p = w.byId.get(id)!; return <li key={id}><span>{SHORT_AGENCY[p.agency]} <span style={{ color: "var(--mist)" }}>· {p.depth_m} m deep</span></span></li>; })}</ol>
          <div className="facts">
            <div className="fact"><div className="v" style={{ color: "var(--concrete)" }}>{inr(c.savings_inr)}</div><div className="k">not spent re-laying the road</div></div>
            <div className="fact"><div className="v">{c.closure_days_saved}</div><div className="k">fewer closure days</div></div>
            <div className="fact"><div className="v">{num(c.shop_days_saved)}</div><div className="k">shop-days given back</div></div>
            <div className="fact"><div className="v">{Math.round(c.merged.p_open_cutoff * 100)}%</div><div className="k">chance open on 31 May (was {Math.round(c.p_open_cutoff_now * 100)}%)</div></div>
          </div>
          {c.merged.compat_blocks.length > 0 && <p className="lead">Can't share a trench: {c.merged.compat_blocks.join(", ")}. These need separate cuts, but one reinstatement.</p>}
        </>
      )}
      {lang && (
        <>
          <div className="langs seg" role="group" aria-label="Notice language">
            {(["en", "mr", "hi"] as Lang[]).map((l) => <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{l === "en" ? "English" : l === "mr" ? "मराठी" : "हिंदी"}</button>)}
          </div>
          <div className="notice" lang={lang}><h4>{n.title}</h4>{n.body.map((b) => <p key={b}>{b}</p>)}</div>
        </>
      )}
      {c.stories.length > 0 && <p className="lead" style={{ marginTop: 14 }}>Scenario: {c.stories[0]}.</p>}
    </div>
  );
}

// ------------------------------------------------------------------------------ before you sign
const AGENCY_OPTIONS: AgencyId[] = ["mgl", "aeml", "telecom", "bmc_hyd", "bmc_swd", "mmrda"];
const VERDICT_COPY = { refuse: ["Don't sign", "Something here makes this dig a waste or a hazard."], merge: ["Merge first", "Another agency is digging this stretch. Sign one joint permit instead."], conditions: ["Sign with conditions", "No clash, but attach the conditions below."], sign: ["Sign", "No clashes, no rules broken."] };

export function CheckTab({ w, roads, windowD }: { w: World; roads: Road[]; windowD: number }) {
  const [agency, setAgency] = useState<AgencyId>("mgl");
  const [start, setStart] = useState("2027-03-01");
  const [duration, setDuration] = useState(30);
  const res = useMemo(() => (roads.length ? checkPermit(w, { roads, agency, start, duration }, windowD) : null), [w, roads, agency, start, duration, windowD]);
  return (
    <div className="pbody">
      <h2>Before you sign</h2>
      <p className="lead">The check a ward engineer should run before approving a trench. It compares the dig with every other plan, the concreting record, the monsoon and the air.</p>
      {!roads.length ? <div className="empty">Click any road on the map to propose a dig there. Pale roads were concreted in the last year.</div> : (
        <>
          <p style={{ margin: "0 0 4px", fontWeight: 600, fontSize: 18 }}>{roads[0].name ?? "Unnamed lane"} <span style={{ color: "var(--mist)", fontWeight: 400 }}>· {roads[0].ward} · {num(res!.lengthM)} m</span></p>
          <div className="form">
            <label>Agency<select value={agency} onChange={(e) => setAgency(e.target.value as AgencyId)}>{AGENCY_OPTIONS.map((a) => <option key={a} value={a}>{w.summary.agencies[a].name}</option>)}</select></label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label>Start<input type="date" value={start} min={w.summary.as_of} onChange={(e) => e.target.value && setStart(e.target.value)} /></label>
              <label>Days<input type="number" min={3} max={240} value={duration} onChange={(e) => setDuration(Math.max(1, +e.target.value || 1))} /></label>
            </div>
          </div>
          {res && (
            <>
              <div className={`verdict ${res.verdict}`} role="status"><b>{VERDICT_COPY[res.verdict][0]}</b><span>{VERDICT_COPY[res.verdict][1]}</span></div>
              {res.findings.map((f) => (
                <div className="finding" key={f.title}>
                  <span className={`ic ${f.level}`} aria-hidden="true">{f.level === "refuse" ? "✕" : f.level === "merge" ? "⇄" : f.level === "warn" ? "!" : "i"}</span>
                  <div><b>{f.title}</b><p>{f.detail}</p></div>
                </div>
              ))}
              {res.suggestion && (
                <div className="suggest">
                  <b>Joint permit with {SHORT_AGENCY[res.suggestion.partner.agency]} ({res.suggestion.partner.id})</b>
                  <p style={{ margin: "6px 0 0" }}>Dig together {fmtDateY(res.suggestion.start)} to {fmtDateY(res.suggestion.end)}. Saves about {inr(res.suggestion.savingsInr)} of reinstatement and {res.suggestion.daysSaved} days of closure.</p>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------- who pays
export function PeopleTab({ w, permit, onPick }: { w: World; permit: Permit | null; onPick: (p: Permit) => void }) {
  const top = useMemo(() => [...w.current].sort((a, b) => b.shop_days - a.shop_days).slice(0, 8), [w]);
  const K = w.summary.kpis;
  return (
    <div className="pbody">
      <h2>Who pays</h2>
      <p className="lead">The bill isn't only rupees. It's the walk to school, the shop with a trench at its door and the ambulance stuck behind a barricade.</p>
      {permit ? (
        <>
          <p style={{ margin: "0 0 2px", fontWeight: 600, fontSize: 18 }}>{permit.road}</p>
          <p className="lead">{SHORT_AGENCY[permit.agency]} · {fmtDate(permit.start)} to {fmtDate(permit.planned_end)} · {permit.length_m} m · {permit.contractor}</p>
          <div className="facts">
            <div className="fact"><div className="v">{num(permit.residents_250m)}</div><div className="k">people live within 250 m</div></div>
            <div className="fact"><div className="v">{permit.shops}</div><div className="k">shops face the trench · {num(permit.shop_days)} shop-days</div></div>
            <div className="fact"><div className="v">{permit.schools}</div><div className="k">schools within 200 m</div></div>
            <div className="fact"><div className="v">{permit.health}</div><div className="k">hospitals and clinics within 200 m</div></div>
            <div className="fact"><div className="v">{permit.detour_m} m</div><div className="k">extra walk around the trench</div></div>
            <div className="fact"><div className="v">{permit.bus_stops_blocked}</div><div className="k">bus stops on the dug stretch</div></div>
          </div>
          {permit.ambulance_route && <div className="finding"><span className="ic warn">!</span><div><b>Ambulance route</b><p>A hospital or clinic sits on this main road. Keep one lane open and tell EMS before work starts.</p></div></div>}
          {permit.strike.map((s) => (
            <div className="finding" key={s}><span className="ic refuse">✕</span><div><b>Strike risk</b>
              <p>This dig is {s}. {s.includes("gas")
                ? "In Thane, an MGL line ruptured during Metro work and gas to 30 buildings was cut off. Mark the main before excavation."
                : "In L ward a 1,200 mm water main was damaged by bridge piling at Kurla and supply was cut across the ward."}</p></div></div>
          ))}
        </>
      ) : <div className="empty">Click a trench on the map to see who lives and works around it.</div>}
      <h3 style={{ font: "600 17px var(--body)", margin: "22px 0 4px" }}>Most shopfronts dug up</h3>
      <ul className="rows">
        {top.map((p) => (
          <li key={p.id}><button onClick={() => onPick(p)}><span className="t">{p.road}</span><span className="m">{SHORT_AGENCY[p.agency]} · {p.shops} shops × {p.duration_d} days</span><span className="n">{num(p.shop_days)}</span></button></li>
        ))}
      </ul>
      <p className="lead" style={{ marginTop: 14 }}>Across the season: {num(K.shop_days)} shop-days, {K.schools_near_digs} school-adjacent digs, {K.ambulance_routes} digs on roads with a hospital or clinic. Population comes from the shared areas file and is still a placeholder.</p>
    </div>
  );
}

// ----------------------------------------------------------------------------- monsoon watch
export function MonsoonTab({ w, onPick }: { w: World; onPick: (p: Permit) => void }) {
  const S = w.summary;
  const risky = useMemo(() => [...w.current].filter((p) => p.p_open_cutoff >= 0.3 && p.status !== "completed").sort((a, b) => b.p_open_cutoff - a.p_open_cutoff).slice(0, 10), [w]);
  const overdue = w.current.filter((p) => p.status === "overdue");
  const settle = w.permits.filter((p) => p.settlement_watch);
  return (
    <div className="pbody">
      <h2>Monsoon watch</h2>
      <p className="lead">{S.days_to_cutoff} days until roads must be motorable. Odds use the planned dates and how badly Mumbai's road works usually overrun.</p>
      <h3 style={{ font: "600 17px var(--body)", margin: "8px 0 4px" }}>Likely still open on 31 May</h3>
      <ul className="rows">
        {risky.map((p) => (
          <li key={p.id}><button onClick={() => onPick(p)}><span className="t">{p.road}</span><span className="m">{SHORT_AGENCY[p.agency]} · starts {fmtDate(p.start)} · {p.duration_d} days</span><span className="n">{Math.round(p.p_open_cutoff * 100)}%</span><span className="bar"><i style={{ width: `${p.p_open_cutoff * 100}%` }} /></span></button></li>
        ))}
      </ul>
      <h3 style={{ font: "600 17px var(--body)", margin: "22px 0 4px" }}>Trenches past their deadline</h3>
      <ul className="rows">
        {overdue.map((p) => (
          <li key={p.id}><button onClick={() => onPick(p)}><span className="t">{p.road}</span>
            <span className="m chain">Escalate: <b>{p.contractor}</b> → <b>{SHORT_AGENCY[p.agency]}</b> → <b>{p.ward} ward Assistant Engineer</b></span>
            <span className="n" style={{ color: "var(--critical)" }}>{p.overdue_days}d</span></button></li>
        ))}
      </ul>
      <h3 style={{ font: "600 17px var(--body)", margin: "22px 0 4px" }}>After the rain</h3>
      <p className="lead">{settle.length} trenches were refilled in the last year. Reinstated trenches settle and become potholes; inspect these after the monsoon and bill the agency that dug them.</p>
      <h3 style={{ font: "600 17px var(--body)", margin: "22px 0 4px" }}>Air while digging</h3>
      <ul className="rows">
        {Object.entries(S.aqi).map(([ward, a]) => (
          <li key={ward}><span className="t">{S.wards[ward] ?? ward}</span><span className="m">{a.live ? `PM10 average ${a.pm10_mean} µg/m³, worst day ${a.pm10_max_day}` : "Air data unavailable offline"}</span><span className="n">{a.days_over_limit}/{a.days}</span></li>
        ))}
      </ul>
      <p className="lead" style={{ marginTop: 8 }}>Days above India's 24-hour PM10 limit (100 µg/m³) in the last 30. Live from Open-Meteo (CAMS model) when the pipeline ran.</p>
    </div>
  );
}

export type { Cluster };
