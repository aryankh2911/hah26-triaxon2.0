import { FlyToInterpolator, type MapViewState } from "@deck.gl/core";
import { PathStyleExtension, type PathStyleExtensionProps } from "@deck.gl/extensions";
import { H3HexagonLayer } from "@deck.gl/geo-layers";
import { PathLayer, ScatterplotLayer } from "@deck.gl/layers";
import DeckGL from "@deck.gl/react";
import { setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { Map as BaseMap } from "react-map-gl/maplibre";
import { Ctx, fmtDate, inr, openOn, Permit, Road, SHORT_AGENCY, World } from "./data";
import type { HexScore } from "./logic";

setWorkerUrl(new URL("maplibre-gl-worker.mjs", document.baseURI).href); // served raw by the vite plugin

export type Mode = "clashes" | "check" | "people" | "monsoon";

type RGBA = [number, number, number, number];
const C = {
  serious: [241, 138, 89, 255] as RGBA, warning: [251, 179, 21, 255] as RGBA, critical: [220, 60, 61, 255] as RGBA,
  solo: [147, 168, 182, 255] as RGBA, concrete: [220, 227, 224, 255] as RGBA, flood: [63, 167, 220, 255] as RGBA,
  faint: [120, 145, 160, 255] as RGBA, metro: [152, 135, 239, 255] as RGBA, pipe: [51, 140, 237, 255] as RGBA,
};
// one-hue sequential ramp (serious/amber) for hidden cost, dark (near surface) -> bright
const RAMP: RGBA[] = [[52, 46, 44, 120], [96, 64, 46, 150], [150, 88, 54, 170], [205, 116, 70, 190], [241, 138, 89, 210], [251, 179, 21, 225]];
const ramp = (s: number): RGBA => (s <= 0 ? [0, 0, 0, 0] : RAMP[Math.min(RAMP.length - 1, Math.floor((s / 100) * RAMP.length))]);

interface Props {
  w: World; mode: Mode; date: string; merged: Set<string>; selectedCluster: string | null; selectedPermit: string | null;
  checkRoads: Road[]; scores: Map<string, HexScore>; clusterOf: Map<string, string>;
  onPickPermit: (p: Permit) => void; onPickRoad: (r: Road) => void; onEmpty: () => void;
}

const VIEW: MapViewState = { longitude: 72.874, latitude: 19.092, zoom: 12.35, pitch: 52, bearing: -18 };

export default function MapView(p: Props) {
  const { w, mode, date, merged } = p;
  const [hover, setHover] = useState<{ x: number; y: number; html: React.ReactNode } | null>(null);
  const [styleFailed, setStyleFailed] = useState(false);
  const [view, setView] = useState<MapViewState>(VIEW);
  // fly to whatever was picked: a clash, a single dig, or the road being checked
  const focus = useMemo(() => {
    const c = w.clusters.find((x) => x.id === p.selectedCluster);
    const paths = c ? c.members.flatMap((m) => w.byId.get(m)!.paths)
      : p.selectedPermit ? w.byId.get(p.selectedPermit)?.paths ?? [] : p.checkRoads.flatMap((r) => r.paths);
    const pts = paths.flat();
    if (!pts.length) return null;
    return [pts.reduce((s, q) => s + q[0], 0) / pts.length, pts.reduce((s, q) => s + q[1], 0) / pts.length] as [number, number];
  }, [w, p.selectedCluster, p.selectedPermit, p.checkRoads]);
  useEffect(() => {
    if (!focus || mode === "check") return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setView((v) => ({ ...v, longitude: focus[0], latitude: focus[1], zoom: 14.2, pitch: 50,
      transitionDuration: reduce ? 0 : 1600, transitionInterpolator: new FlyToInterpolator() }));
  }, [focus, mode]);
  const monsoon = date > w.summary.cutoff;
  const mergedMembers = useMemo(() => new Set(w.clusters.filter((c) => merged.has(c.id)).flatMap((c) => c.members)), [w, merged]);
  const selMembers = useMemo(() => new Set(w.clusters.find((c) => c.id === p.selectedCluster)?.members ?? []), [w, p.selectedCluster]);

  const permitColor = (x: Permit): RGBA => {
    const open = openOn(x, date);
    if (mergedMembers.has(x.id)) return open ? C.concrete : [220, 227, 224, 90];
    if (!open) return x.start > date ? [120, 145, 160, 70] : [90, 105, 115, 110];
    if (monsoon) return C.flood;
    if (x.redig_new_road || x.status === "overdue") return C.critical;
    if (p.clusterOf.has(x.id)) return C.serious;
    return C.solo;
  };

  const focusOn = Boolean(p.selectedCluster || p.selectedPermit);
  const layers = [
    mode !== "check" && new H3HexagonLayer<[string, HexScore]>({
      id: "hex", data: [...p.scores.entries()], getHexagon: (d) => d[0], extruded: true, coverage: 0.92,
      getFillColor: (d) => ramp(d[1].score), getElevation: (d) => Math.sqrt(Math.max(d[1].waste, 0)) * 0.07,
      elevationScale: focusOn ? 0.08 : 1, opacity: focusOn ? 0.16 : 0.38, pickable: true, material: { ambient: 0.5, diffuse: 0.6, shininess: 20 },
      transitions: { getElevation: 900, getFillColor: 900, elevationScale: 900 }, updateTriggers: { getElevation: p.scores, getFillColor: p.scores },
      onHover: (i) => setHover(i.object ? { x: i.x, y: i.y, html: <HexTip w={w} h={i.object[0]} s={i.object[1]} /> } : null),
    }),
    (mode === "people" || mode === "monsoon") && new PathLayer<Ctx, PathStyleExtensionProps<Ctx>>({
      id: "pipes", data: w.ctx.filter((c) => c.kind === "pipeline" && c.paths), getPath: (c) => c.paths![0], getColor: [...C.pipe.slice(0, 3), 200] as RGBA,
      getWidth: 7, widthUnits: "pixels", getDashArray: [6, 3], dashJustified: true, extensions: [new PathStyleExtension({ dash: true })],
    }),
    new PathLayer<Ctx>({
      id: "metro", data: w.ctx.filter((c) => c.kind === "metro" && c.paths), getPath: (c) => c.paths![0], getColor: [...C.metro.slice(0, 3), 110] as RGBA,
      getWidth: 2, widthUnits: "pixels",
    }),
    mode === "check" && new PathLayer<Road>({
      id: "roads", data: w.roads, getPath: (r) => r.paths[0], pickable: true, autoHighlight: true, highlightColor: [251, 179, 21, 220],
      getColor: (r) => (r.concreted_on ? [220, 227, 224, 120] : [147, 168, 182, 70]), getWidth: (r) => (r.hw === "residential" || r.hw === "living_street" ? 2 : 4),
      widthUnits: "pixels", widthMinPixels: 2,
      onHover: (i) => setHover(i.object ? { x: i.x, y: i.y, html: <><b>{i.object.name ?? "Unnamed lane"}</b>{i.object.concreted_on ? `Concreted ${fmtDate(i.object.concreted_on)}` : "Click to check a new dig here"}</> } : null),
      onClick: (i) => { if (i.object) p.onPickRoad(i.object); },
    }),
    selMembers.size > 0 && new PathLayer<Permit, PathStyleExtensionProps<Permit>>({
      id: "sel-halo", data: w.current.filter((x) => selMembers.has(x.id)), getPath: (x) => x.paths[0],
      getColor: mergedMembers.has([...selMembers][0]) ? [220, 227, 224, 70] : [251, 179, 21, 80], getWidth: 26, widthUnits: "pixels",
      getDashArray: [3, 2], extensions: [new PathStyleExtension({ dash: true })], updateTriggers: { getColor: [...merged] },
    }),
    new PathLayer<Permit>({
      id: "trenches", data: w.current, getPath: (x) => x.paths[0], pickable: mode !== "check",
      getColor: permitColor, getWidth: (x) => (openOn(x, date) ? (selMembers.has(x.id) ? 10 : 6) : 3), widthUnits: "pixels", capRounded: true,
      transitions: { getColor: 600, getWidth: 400 },
      updateTriggers: { getColor: [date, [...merged].join(), monsoon], getWidth: [date, p.selectedCluster] },
      onHover: (i) => setHover(i.object ? { x: i.x, y: i.y, html: <PermitTip x={i.object} /> } : null),
      onClick: (i) => { if (i.object) p.onPickPermit(i.object); },
    }),
    mode === "check" && p.checkRoads.length > 0 && new PathLayer<Road>({
      id: "check-sel", data: p.checkRoads, getPath: (r) => r.paths[0], getColor: [251, 179, 21, 255], getWidth: 9, widthUnits: "pixels",
    }),
    mode === "people" && new ScatterplotLayer<Ctx>({
      id: "poi", data: w.ctx.filter((c) => c.point && (c.kind === "school" || c.kind === "health")), getPosition: (c) => c.point!,
      getFillColor: (c) => (c.kind === "school" ? [228, 236, 239, 220] : [241, 138, 89, 220]), getRadius: 4, radiusUnits: "pixels",
      stroked: true, getLineColor: [14, 27, 38, 255], lineWidthMinPixels: 1.5, pickable: true,
      onHover: (i) => setHover(i.object ? { x: i.x, y: i.y, html: <><b>{i.object.name ?? (i.object.kind === "school" ? "School" : "Clinic")}</b>{i.object.kind === "school" ? "School" : "Hospital or clinic"}</> } : null),
    }),
  ].filter(Boolean);

  return (
    <div className="mapwrap" style={styleFailed ? { background: "#0b1720" } : undefined}>
      <DeckGL viewState={view} onViewStateChange={(e) => setView(e.viewState as MapViewState)} controller layers={layers} onClick={(i) => { if (!i.object) p.onEmpty(); }}
        getCursor={({ isHovering }) => (isHovering ? "pointer" : "grab")}>
        {!styleFailed && <BaseMap mapStyle="https://tiles.openfreemap.org/styles/dark" onError={() => setStyleFailed(true)} attributionControl={{ compact: true }} />}
      </DeckGL>
      <div className="monsoon-tint" style={{ opacity: monsoon ? 1 : 0 }} />
      <RainCanvas intensity={monsoon ? 1 : 0} />
      {hover && <div className="maptip" style={{ left: hover.x + 14, top: hover.y + 14 }}>{hover.html}</div>}
      <MapLegend mode={mode} monsoon={monsoon} />
      <div className="mapnote">Permits are simulated on real OpenStreetMap roads · basemap © OpenFreeMap, OSM</div>
    </div>
  );
}

function MapLegend({ mode, monsoon }: { mode: Mode; monsoon: boolean }) {
  const rows: [string, string, boolean?][] = mode === "check"
    ? [["#fbb315", "Your proposed dig"], ["#dce3e0", "Concreted in the last year"], ["#93a8b6", "Other roads (click one)"]]
    : [["#f18a59", "Dig that clashes with another"], ["#dc3c3d", "Re-digs a new road, or overdue"], ["#93a8b6", "Dig with no clash"],
      ["#dce3e0", "Merged: one shared trench"], ["#3fa7dc", monsoon ? "Open during the monsoon" : "Open after 31 May"]];
  return (
    <div className="maplegend legend" aria-label="Map legend">
      {rows.map(([c, l]) => <div key={l}><span className="sw" style={{ background: c }} />{l}</div>)}
      {mode !== "check" && <div><span className="sw" style={{ background: "linear-gradient(90deg,#342e2c,#f18a59,#fbb315)" }} />Hex height and colour: money wasted</div>}
      {(mode === "people" || mode === "monsoon") && <div><span className="sw" style={{ background: "repeating-linear-gradient(90deg,#338ced 0 6px,transparent 6px 9px)" }} />Trunk water pipeline (OSM)</div>}
    </div>
  );
}

function PermitTip({ x }: { x: Permit }) {
  return (
    <>
      <b>{x.road}</b>
      {SHORT_AGENCY[x.agency]} · {fmtDate(x.start)} to {fmtDate(x.planned_end)} · {x.length_m} m
      {x.redig_new_road && <div>Road concreted {Math.round(x.months_since_concreted ?? 0)} months earlier</div>}
      {x.status === "overdue" && <div>{x.overdue_days} days past its deadline</div>}
      {x.cluster && <div>Part of a clash. Click for the bill</div>}
    </>
  );
}

function HexTip({ w, h, s }: { w: World; h: string; s: HexScore }) {
  const v = w.layer[h];
  return (
    <>
      <b>Dig score {s.score}{s.score !== s.before ? ` (was ${s.before})` : ""}</b>
      {v.metrics.trench_m > 0 ? <>{inr(s.waste)} avoidable · {v.metrics.planned_digs} digs<div style={{ marginTop: 4 }}>{v.reasons[0]}</div></> : "No digs planned here"}
    </>
  );
}

/** 2D rain over the map once the timeline passes 31 May. */
export function RainCanvas({ intensity, density = 900 }: { intensity: number; density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const level = useRef(intensity);
  level.current = intensity;
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const drops = Array.from({ length: density }, () => ({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.8, l: 10 + Math.random() * 16 }));
    let shown = 0;
    const draw = () => {
      const W = (cv.width = cv.clientWidth * devicePixelRatio), H = (cv.height = cv.clientHeight * devicePixelRatio);
      shown += (level.current - shown) * 0.05;
      ctx.clearRect(0, 0, W, H);
      if (shown > 0.01) {
        ctx.strokeStyle = `rgba(170, 205, 228, ${0.35 * shown})`;
        ctx.lineWidth = devicePixelRatio;
        ctx.beginPath();
        const n = Math.floor(drops.length * shown);
        for (let i = 0; i < n; i++) {
          const d = drops[i];
          if (!reduce) { d.y += d.v * 0.012; d.x += 0.0016; if (d.y > 1) { d.y = -0.05; d.x = Math.random(); } }
          const x = d.x * W, y = d.y * H;
          ctx.moveTo(x, y); ctx.lineTo(x + d.l * 0.25 * devicePixelRatio, y + d.l * devicePixelRatio);
        }
        ctx.stroke();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [density]);
  return <canvas ref={ref} className="rain-canvas" aria-hidden="true" style={{ width: "100%", height: "100%" }} />;
}
