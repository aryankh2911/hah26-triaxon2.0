// "Monsoon Descent": the season replayed in 14 seconds over the real road network of K/E, H/E and L.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { addDays, billTotals, daysBetween, fmtDateY, inr, num } from "./data";
import type { DigWorld, LngLat } from "./data";

export interface IntroHex { h3_id: string; ring: LngLat[]; waste: number }
type World = DigWorld & { hexes: IntroHex[] };

const T_TOTAL = 15;          // seconds
const T_SEASON = [1.6, 11];  // season replay window (seconds)
const SEASON_END = "2027-06-25";

function useProjector(w: World) {
  return useMemo(() => {
    const [x0, y0, x1, y1] = w.summary.bbox;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const kx = Math.cos((cy * Math.PI) / 180) * 111_320 / 100, ky = 110_540 / 100; // 1 unit = 100 m
    return (p: LngLat): [number, number] => [(p[0] - cx) * kx, -(p[1] - cy) * ky];
  }, [w]);
}

/** Thin dim lines: every road we know about, plus the hex grid. */
function Network({ w }: { w: World }) {
  const proj = useProjector(w);
  const [roads, hexes] = useMemo(() => {
    const r: number[] = [];
    for (const road of w.roads) for (const path of road.paths) for (let i = 0; i < path.length - 1; i++) {
      const a = proj(path[i]), b = proj(path[i + 1]);
      r.push(a[0], 0.01, a[1], b[0], 0.01, b[1]);
    }
    const h: number[] = [];
    for (const hx of w.hexes) for (let i = 0; i < hx.ring.length - 1; i++) {
      const a = proj(hx.ring[i]), b = proj(hx.ring[i + 1]);
      h.push(a[0], 0.005, a[1], b[0], 0.005, b[1]);
    }
    const g1 = new THREE.BufferGeometry(); g1.setAttribute("position", new THREE.Float32BufferAttribute(r, 3));
    const g2 = new THREE.BufferGeometry(); g2.setAttribute("position", new THREE.Float32BufferAttribute(h, 3));
    return [g1, g2];
  }, [w, proj]);
  return (
    <group>
      <lineSegments geometry={roads}><lineBasicMaterial color="#3a5466" transparent opacity={0.55} /></lineSegments>
      <lineSegments geometry={hexes}><lineBasicMaterial color="#25394a" transparent opacity={0.5} /></lineSegments>
    </group>
  );
}

const trenchVert = /* glsl */ `
  attribute float aStart; attribute float aEnd; attribute float aClash; attribute float aFlood;
  uniform float uDay; uniform float uCut;
  varying float vOpen; varying float vDone; varying float vClash; varying float vFlood; varying float vAge;
  void main() {
    vOpen = smoothstep(aStart, aStart + 4.0, uDay) * (1.0 - step(aEnd, uDay));
    vDone = step(aEnd, uDay);
    vClash = aClash;
    vFlood = aFlood * step(uCut, uDay) * (1.0 - vDone);
    vAge = clamp((uDay - aStart) / 6.0, 0.0, 1.0);
    vec3 p = position;
    p.y += 0.02 + 0.25 * vOpen * (1.0 - vAge);   // the crack "pops" open, then settles
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const trenchFrag = /* glsl */ `
  uniform float uTime;
  varying float vOpen; varying float vDone; varying float vClash; varying float vFlood; varying float vAge;
  void main() {
    vec3 ember = mix(vec3(0.95, 0.54, 0.35), vec3(1.0, 0.72, 0.1), vClash);       // serious -> warning
    vec3 flood = vec3(0.25, 0.66, 0.86) * (1.4 + 0.6 * sin(uTime * 5.0));
    vec3 patchc = vec3(0.30, 0.36, 0.40);
    vec3 c = mix(ember * (1.6 + 1.4 * vClash), flood, vFlood);
    float a = max(vOpen, vFlood);
    c = mix(patchc, c, a);
    float alpha = max(a, vDone * 0.45);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(c, alpha);
  }`;

/** Every dig of the season as a ribbon that opens on its real start date. */
function Trenches({ w, day, cutDay }: { w: World; day: React.RefObject<number>; cutDay: number }) {
  const proj = useProjector(w);
  const mat = useRef<THREE.ShaderMaterial>(null);
  const geom = useMemo(() => {
    const pos: number[] = [], st: number[] = [], en: number[] = [], cl: number[] = [], fl: number[] = [];
    const s0 = w.summary.season_start;
    const half = 0.16;
    for (const p of w.current) {
      const a0 = daysBetween(s0, p.start);
      const a1 = p.status === "overdue" ? 9999 : daysBetween(s0, p.planned_end) + Math.round(p.duration_d * 0.35);
      const clash = p.cluster ? 1 : 0;
      const flood = p.p_open_cutoff >= 0.5 ? 1 : 0;
      for (const path of p.paths) for (let i = 0; i < path.length - 1; i++) {
        const [ax, az] = proj(path[i]), [bx, bz] = proj(path[i + 1]);
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
        const nx = (-dz / L) * half, nz = (dx / L) * half;
        const quad = [ax + nx, az + nz, ax - nx, az - nz, bx + nx, bz + nz, bx - nx, bz - nz];
        const tri = [0, 1, 2, 2, 1, 3];
        for (const k of tri) { pos.push(quad[k * 2], 0, quad[k * 2 + 1]); st.push(a0); en.push(a1); cl.push(clash); fl.push(flood); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aStart", new THREE.Float32BufferAttribute(st, 1));
    g.setAttribute("aEnd", new THREE.Float32BufferAttribute(en, 1));
    g.setAttribute("aClash", new THREE.Float32BufferAttribute(cl, 1));
    g.setAttribute("aFlood", new THREE.Float32BufferAttribute(fl, 1));
    return g;
  }, [w, proj]);
  const uniforms = useMemo(() => ({ uDay: { value: 0 }, uCut: { value: cutDay }, uTime: { value: 0 } }), [cutDay]);
  useFrame((s) => {
    if (!mat.current) return;
    mat.current.uniforms.uDay.value = day.current ?? 0;
    mat.current.uniforms.uTime.value = s.clock.elapsedTime;
  });
  return (
    <mesh geometry={geom}>
      <shaderMaterial ref={mat} vertexShader={trenchVert} fragmentShader={trenchFrag} uniforms={uniforms}
        transparent depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

const rainVert = /* glsl */ `
  attribute vec4 aDrop; attribute float aTip;
  uniform float uTime; uniform float uIntensity;
  varying float vA; varying float vTip;
  void main() {
    float H = 60.0;
    float y = mod(aDrop.z - uTime * aDrop.w, H);
    float len = 0.9 + aDrop.w * 0.02;
    vec3 p = vec3(aDrop.x + aTip * 0.25, y + aTip * len, aDrop.y);
    vA = step(fract(aDrop.x * 13.37 + aDrop.y * 7.1), uIntensity);
    vTip = aTip;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const rainFrag = /* glsl */ `
  varying float vA; varying float vTip;
  void main() { if (vA < 0.5) discard; gl_FragColor = vec4(0.62, 0.78, 0.88, 0.18 + 0.32 * vTip); }`;

function Rain({ intensity }: { intensity: React.RefObject<number> }) {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const geom = useMemo(() => {
    const N = 14000, drop: number[] = [], tip: number[] = [], pos: number[] = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) {
      const x = (rnd() - 0.5) * 160, z = (rnd() - 0.5) * 160, ph = rnd() * 60, sp = 22 + rnd() * 18;
      for (const t of [0, 1]) { drop.push(x, z, ph, sp); tip.push(t); pos.push(0, 0, 0); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aDrop", new THREE.Float32BufferAttribute(drop, 4));
    g.setAttribute("aTip", new THREE.Float32BufferAttribute(tip, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 30, 0), 200);
    return g;
  }, []);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uIntensity: { value: 0.15 } }), []);
  useFrame((s) => {
    if (!mat.current) return;
    mat.current.uniforms.uTime.value = s.clock.elapsedTime;
    mat.current.uniforms.uIntensity.value = intensity.current ?? 0.15;
  });
  return (
    <lineSegments geometry={geom} frustumCulled={false}>
      <shaderMaterial ref={mat} vertexShader={rainVert} fragmentShader={rainFrag} uniforms={uniforms} transparent depthWrite={false} />
    </lineSegments>
  );
}

/** The finale: every hex grows a column as tall as the money wasted there. */
function BillColumns({ w, rise }: { w: World; rise: React.RefObject<number> }) {
  const proj = useProjector(w);
  const ref = useRef<THREE.InstancedMesh>(null);
  const items = useMemo(() => w.hexes
    .map((h) => ({ h, waste: h.waste }))
    .filter((x) => x.waste > 0)
    .map(({ h, waste }) => {
      const pts = h.ring.slice(0, -1).map(proj);
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      const r = Math.max(...pts.map((p) => Math.hypot(p[0] - cx, p[1] - cz))) * 0.86;
      const ang = Math.atan2(pts[0][1] - cz, pts[0][0] - cx);
      return { cx, cz, r, ang, height: Math.sqrt(waste) };
    }), [w, proj]);
  const maxH = Math.max(1, ...items.map((i) => i.height));
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const k = rise.current ?? 0;
    items.forEach((it, i) => {
      const e = Math.min(Math.max(k * 1.6 - (i % 7) * 0.08, 0), 1);
      const h = Math.max((it.height / maxH) * 14 * (1 - Math.pow(1 - e, 3)), 0.001);
      dummy.position.set(it.cx, h / 2, it.cz);
      dummy.rotation.set(0, -it.ang + Math.PI / 6, 0);
      dummy.scale.set(it.r * 0.62, h, it.r * 0.62);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.visible = k > 0.001;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} visible={false}>
      <cylinderGeometry args={[1, 1, 1, 6]} />
      <meshStandardMaterial color="#f18a59" emissive="#f18a59" emissiveIntensity={0.7} transparent opacity={0.5} roughness={0.5} depthWrite={false} />
    </instancedMesh>
  );
}

function Water({ level }: { level: React.RefObject<number> }) {
  const m = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    if (!m.current) return;
    m.current.position.y = -0.6 + (level.current ?? 0) * 0.75 + Math.sin(s.clock.elapsedTime * 1.3) * 0.01;
    (m.current.material as THREE.MeshStandardMaterial).opacity = 0.12 + Math.min(level.current ?? 0, 1) * 0.55;
  });
  return (
    <mesh ref={m} rotation-x={-Math.PI / 2} position={[0, -0.6, 0]}>
      <planeGeometry args={[400, 400]} />
      <meshStandardMaterial color="#1f6f99" emissive="#0d3550" emissiveIntensity={0.6} transparent opacity={0.12} roughness={0.06} metalness={0.6} depthWrite={false} />
    </mesh>
  );
}

function Director({ progress }: { progress: React.RefObject<number> }) {
  const { camera } = useThree();
  useFrame((s) => {
    const p = progress.current ?? 0;
    const e = 1 - Math.pow(1 - Math.min(p / 0.78, 1), 3);       // ease-out descent
    const ang = -0.55 + e * 0.75 + Math.sin(s.clock.elapsedTime * 0.08) * 0.03;
    const pull = Math.min(Math.max((p - 0.8) / 0.18, 0), 1);
    const pe = pull * pull * (3 - 2 * pull);
    const r = 120 - e * 78 + pe * 34, h = 96 - e * 66 + pe * 30;
    camera.position.set(Math.sin(ang) * r, h, Math.cos(ang) * r);
    camera.lookAt(0, 0, -4 + e * 4);
  });
  return null;
}

interface Props { dig: DigWorld; hexes: IntroHex[]; onEnter: () => void; reduced: boolean }

export default function Intro({ dig, hexes, onEnter, reduced }: Props) {
  const w: World = useMemo(() => ({ ...dig, hexes }), [dig, hexes]);
  const bt = billTotals(dig.bill);
  const S = w.summary, K = S.kpis;
  const cutDay = daysBetween(S.season_start, S.cutoff);
  const seasonLen = daysBetween(S.season_start, SEASON_END);
  const progress = useRef(reduced ? 1 : 0);
  const day = useRef(reduced ? seasonLen : 0);
  const rain = useRef(0.12);
  const water = useRef(reduced ? 1 : 0);
  const bill = useRef(reduced ? 1 : 0);
  const [hud, setHud] = useState({ date: S.season_start, open: 0, km: 0, phase: reduced ? 4 : 0 });
  const [leaving, setLeaving] = useState(false);
  const [run, setRun] = useState(0);
  const start = useRef<number | null>(null);

  useEffect(() => {
    if (reduced) return;
    let raf = 0, last = 0;
    const tick = (t: number) => {
      if (start.current === null) start.current = t;
      const el = (t - start.current) / 1000;
      progress.current = Math.min(el / T_TOTAL, 1);
      const sp = Math.min(Math.max((el - T_SEASON[0]) / (T_SEASON[1] - T_SEASON[0]), 0), 1);
      day.current = sp * seasonLen;
      rain.current = 0.12 + 0.88 * Math.pow(Math.min(day.current / cutDay, 1), 3);
      water.current = Math.min(Math.max((day.current - cutDay) / 18, 0), 1) + (el > T_SEASON[1] ? Math.min((el - T_SEASON[1]) / 3, 1) * 0.4 : 0);
      bill.current = el > T_SEASON[1] + 1.0 ? Math.min((el - T_SEASON[1] - 1.0) / 2.6, 1) : 0;
      if (t - last > 90) {
        last = t;
        const date = addDays(S.season_start, Math.round(day.current));
        const open = w.current.filter((p) => p.start <= date && (p.status === "overdue" || addDays(p.planned_end, Math.round(p.duration_d * 0.35)) >= date));
        const phase = el < T_SEASON[0] ? 0 : date < S.freeze ? 1 : date < S.cutoff ? 2 : el < T_SEASON[1] + 1.2 ? 3 : 4;
        setHud({ date, open: open.length, km: open.reduce((s, p) => s + p.length_m, 0) / 1000, phase });
      }
      if (el < T_TOTAL + 0.5) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, w, S, cutDay, seasonLen, run]);

  const enter = () => { setLeaving(true); setTimeout(onEnter, 650); };
  const replay = () => { start.current = null; progress.current = 0; day.current = 0; water.current = 0; bill.current = 0; setRun((r) => r + 1); };

  const lines: [string, string][] = [
    ["Mumbai digs the same road again and again.", "Every dig below is a permit in wards K-East, H-East and L this season, placed on the real street it would cut."],
    ["The trenching season opens.", `${K.permits_this_season} permits. ${K.trench_km} km of trench. ${K.deemed_approvals} of them gas lines with deemed approval, signed without a clash check.`],
    [`New digging should stop on ${fmtDateY(S.freeze)}.`, `${K.after_freeze_starts} permits start after it anyway.`],
    ["Then the rain comes.", `${Math.round(K.expected_open_on_cutoff)} digs are likely still open on ${fmtDateY(S.cutoff)}: ${num(K.expected_open_m_on_cutoff)} m of open trench filling with water.`],
    [`${inr(K.savings_inr)} spent digging up roads that were just dug.`, `${K.clusters} stretches get dug two to six times in a few months. Planned together, they would be dug once.`],
  ];
  const yearly = bt ? bt.fiscal + bt.transit + K.savings_inr : null;
  const [title, sub] = lines[hud.phase];
  const flooded = hud.date >= S.cutoff;

  return (
    <div className={`intro${leaving ? " leaving" : ""}`} role="region" aria-label="Season replay">
      <Canvas dpr={[1, 1.6]} camera={{ fov: 42, near: 0.5, far: 600, position: [0, 96, 120] }} gl={{ antialias: true }}>
        <color attach="background" args={["#0A1018"]} />
        <fogExp2 attach="fog" args={["#0A1018", 0.0105]} />
        <ambientLight intensity={0.35} />
        <directionalLight position={[30, 60, 20]} intensity={0.6} color="#9fc3dc" />
        <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, 0]}>
          <planeGeometry args={[400, 400]} />
          <meshStandardMaterial color="#0D1720" roughness={0.35} metalness={0.4} />
        </mesh>
        <Network w={w} />
        <Trenches w={w} day={day} cutDay={cutDay} />
        <Water level={water} />
        <BillColumns w={w} rise={bill} />
        <Rain intensity={rain} />
        <Director progress={progress} />
        <EffectComposer>
          <Bloom intensity={1.25} luminanceThreshold={0.55} luminanceSmoothing={0.2} mipmapBlur />
          <Vignette eskil={false} offset={0.22} darkness={0.75} />
        </EffectComposer>
      </Canvas>

      <div className={`intro-clock${flooded ? " flood" : ""}`} aria-live="off">
        {fmtDateY(hud.date)}
        <small>{hud.open} trenches open · {hud.km.toFixed(1)} km of road dug up</small>
      </div>
      <div className="intro-copy">
        <div className="intro-line" key={hud.phase}>{hud.phase === 3 ? <span className="hazard-text">{title}</span> : title}</div>
        <p className="intro-sub">{sub}</p>
        {hud.phase === 4 && yearly != null && bt && (
          <div className="intro-bill">
            <div className="intro-bill-total">This is one line of Mumbai's invisible bill: <b>{inr(yearly)}</b> a year in three wards.</div>
            <div className="intro-bill-items">
              <span><i style={{ background: "#F5B942" }} />Roads that don't pay for themselves <b>{inr(bt.fiscal)}</b></span>
              <span><i style={{ background: "#F08A45" }} />Roads dug twice <b>{inr(K.savings_inr)}</b></span>
              <span><i style={{ background: "#EF5350" }} />Night workers paying for autos <b>{inr(bt.transit)}</b></span>
            </div>
          </div>
        )}
        {hud.phase === 4 && (
          <div className="intro-actions">
            <button className="btn-primary" onClick={enter} autoFocus>Open the city's bill</button>
            <button className="btn-quiet" onClick={replay}>Replay the season</button>
          </div>
        )}
      </div>
      {hud.phase < 4 && <button className="intro-skip" onClick={enter}>Skip intro</button>}
    </div>
  );
}
