// X-ray street: a cutaway of one road. "As planned" cuts it open once per agency; "Merged" cuts it once.
import { Html, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { AgencyId, Cluster, fmtDate, Permit, SHORT_AGENCY, World } from "./data";

const LEN = 22, HALF = LEN / 2, STEP = 2.6;
const LANE: Record<string, number> = { telecom: -5.2, gas: -3.3, power: -1.3, water: 1.2, sewer: 3.4, metro: 5.4, road: 0 };
const RADIUS: Record<string, number> = { telecom: 0.07, gas: 0.11, power: 0.09, water: 0.3, sewer: 0.38, metro: 0.34, road: 0 };

interface Dig { p: Permit; lane: number; depth: number; color: string; width: number; label: string; stack: number }

function Strata({ cc }: { cc: boolean }) {
  return (
    <group>
      <mesh position={[0, -0.15, 0]}><boxGeometry args={[LEN, 0.3, 14]} /><meshStandardMaterial color={cc ? "#b9c1bf" : "#2c3338"} roughness={0.9} /></mesh>
      <mesh position={[0, -0.55, 0]}><boxGeometry args={[LEN, 0.5, 14]} /><meshStandardMaterial color="#7a6d58" roughness={1} /></mesh>
      <mesh position={[0, -2.0, 0]}><boxGeometry args={[LEN, 2.4, 14]} /><meshStandardMaterial color="#5b4534" roughness={1} /></mesh>
      {/* footpaths */}
      {[-7.6, 7.6].map((z) => <mesh key={z} position={[0, 0.08, z]}><boxGeometry args={[LEN, 0.46, 1.2]} /><meshStandardMaterial color="#6f7478" roughness={0.95} /></mesh>)}
    </group>
  );
}

function DigAnim({ dig, i, t, merged, total }: { dig: Dig; i: number; t: React.RefObject<number>; merged: boolean; total: number }) {
  const voidRef = useRef<THREE.Mesh>(null), pipeRef = useRef<THREE.Mesh>(null), patchRef = useRef<THREE.Mesh>(null);
  const t0 = merged ? 0 : i * STEP;
  const patchColor = useMemo(() => new THREE.Color().setHSL(0.58, 0.04, 0.16 + ((i * 37) % 5) * 0.035), [i]);
  const sink = merged ? 0 : -((i * 13) % 4) * 0.006;   // patches settle unevenly: tomorrow's pothole
  useFrame(() => {
    const k = (t.current ?? 0) - t0;
    const open = merged ? Math.min(Math.max(k / 0.8, 0), 1) * (1 - Math.min(Math.max((k - (1.0 + total * 0.35)) / 0.8, 0), 1))
      : Math.min(Math.max(k / 0.7, 0), 1) * (1 - Math.min(Math.max((k - 1.7) / 0.6, 0), 1));
    const lay = merged ? Math.min(Math.max((k - 0.8 - i * 0.35) / 0.35, 0), 1) : Math.min(Math.max((k - 0.7) / 0.8, 0), 1);
    const patched = merged ? (k > 1.0 + total * 0.35 ? 1 : 0) : (k > 1.9 ? 1 : 0);
    if (voidRef.current) { voidRef.current.visible = open > 0.01; voidRef.current.scale.y = Math.max(open, 0.001); voidRef.current.position.y = 0.03 - (dig.depth + 0.35) * open / 2; }
    if (pipeRef.current) { pipeRef.current.visible = lay > 0.01; pipeRef.current.scale.y = Math.max(lay, 0.001); pipeRef.current.position.x = -HALF + (LEN * lay) / 2; }
    if (patchRef.current) patchRef.current.visible = patched > 0 && !merged;
  });
  const r = RADIUS[dig.p.utility] || 0.1;
  return (
    <group>
      <mesh ref={voidRef} position={[0, 0, dig.lane]}>
        <boxGeometry args={[LEN + 0.06, dig.depth + 0.35, dig.width]} />
        <meshStandardMaterial color="#05090c" roughness={1} />
      </mesh>
      {dig.p.utility !== "road" && (
        <mesh ref={pipeRef} position={[0, -dig.depth, dig.lane]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[r, r, LEN, 24]} />
          <meshStandardMaterial color={dig.color} emissive={dig.color} emissiveIntensity={0.35} roughness={0.4} />
        </mesh>
      )}
      <mesh ref={patchRef} position={[0, 0.02 + sink, dig.lane]} visible={false}>
        <boxGeometry args={[LEN + 0.04, 0.04, dig.width + 0.5]} />
        <meshStandardMaterial color={patchColor} roughness={0.8} />
      </mesh>
      <Html position={[HALF + 0.4, -dig.depth + dig.stack * 0.55, dig.lane]} center={false} zIndexRange={[10, 0]}>
        <div className="xlabel" style={{ borderLeftColor: dig.color }}>{dig.label}</div>
      </Html>
    </group>
  );
}

function Scene({ digs, merged, cc, onT }: { digs: Dig[]; merged: boolean; cc: boolean; onT: (t: number) => void }) {
  const t = useRef(0);
  const last = useRef(0);
  useFrame((_, dt) => {
    t.current += Math.min(dt, 0.05);
    if (t.current - last.current > 0.15) { last.current = t.current; onT(t.current); }
  });
  const sharedWidth = merged ? Math.max(...digs.map((d) => d.lane)) - Math.min(...digs.map((d) => d.lane)) + 1.6 : 0;
  const mid = merged ? (Math.max(...digs.map((d) => d.lane)) + Math.min(...digs.map((d) => d.lane))) / 2 : 0;
  const maxDepth = Math.max(...digs.map((d) => d.depth));
  return (
    <>
      <color attach="background" args={["#0b141b"]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[20, 25, 12]} intensity={1.3} castShadow />
      <directionalLight position={[-10, 8, -14]} intensity={0.35} color="#9fc3dc" />
      <Strata cc={cc} />
      {merged ? (
        <>
          <DigAnim dig={{ ...digs[0], lane: mid, width: sharedWidth, depth: maxDepth, label: "One shared trench", color: "#dce3e0", p: { ...digs[0].p, utility: "road" } }} i={0} t={t} merged total={digs.length} />
          {digs.map((d, i) => <MergedPipe key={d.p.id} d={d} i={i} t={t} />)}
        </>
      ) : digs.map((d, i) => <DigAnim key={d.p.id} dig={d} i={i} t={t} merged={false} total={digs.length} />)}
      <OrbitControls target={[7, -1.1, 0]} enablePan={false} minDistance={12} maxDistance={60} maxPolarAngle={Math.PI * 0.55} />
    </>
  );
}

function MergedPipe({ d, i, t }: { d: Dig; i: number; t: React.RefObject<number> }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const lay = Math.min(Math.max(((t.current ?? 0) - 0.8 - i * 0.35) / 0.35, 0), 1);
    if (ref.current) { ref.current.visible = lay > 0.01; ref.current.scale.y = Math.max(lay, 0.001); ref.current.position.x = -HALF + (LEN * lay) / 2; }
  });
  const r = RADIUS[d.p.utility] || 0.1;
  if (d.p.utility === "road") return null;
  return (
    <group>
      <mesh ref={ref} position={[0, -d.depth, d.lane]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[r, r, LEN, 24]} />
        <meshStandardMaterial color={d.color} emissive={d.color} emissiveIntensity={0.35} roughness={0.4} />
      </mesh>
      <Html position={[HALF + 0.4, -d.depth + d.stack * 0.55, d.lane]} zIndexRange={[10, 0]}>
        <div className="xlabel" style={{ borderLeftColor: d.color }}>{i + 1}. {SHORT_AGENCY[d.p.agency]} · {d.depth} m</div>
      </Html>
    </group>
  );
}

/** The 3D cutaway, used as the "3D orbit" view of the Street lab. */
export function OrbitView({ w, c, merged, run, onT }: { w: World; c: Cluster; merged: boolean; run: number; onT: (t: number) => void }) {
  const members = c.members.map((id) => w.byId.get(id)!).sort((a, b) => a.start.localeCompare(b.start));
  const ordered = merged ? c.merged.order.map((id) => w.byId.get(id)!) : members;
  const digs: Dig[] = ordered.map((p) => ({
    p, lane: LANE[p.utility] ?? 0, depth: p.utility === "road" ? 0.45 : p.depth_m, color: w.summary.agencies[p.agency as AgencyId].color,
    width: p.utility === "road" ? 13.6 : 1.3,
    label: `${fmtDate(p.start)} · ${SHORT_AGENCY[p.agency]} · ${p.duration_d} days`, stack: 0,
  }));
  const seen = new Map<number, number>();
  for (const dg of digs) { dg.stack = seen.get(dg.lane) ?? 0; seen.set(dg.lane, dg.stack + 1); }
  return (
    <Canvas key={`${run}-${merged}`} camera={{ position: [31, 4.2, 4.5], fov: 38 }} shadows dpr={[1, 1.6]}>
      <Scene digs={digs} merged={merged} cc={c.surface === "cc"} onT={onT} />
    </Canvas>
  );
}

export const ORBIT_STEP = STEP;
