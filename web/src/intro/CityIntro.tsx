// "The Invisible Bill" opening: one 3D city, three hidden costs.
//   Act 1 Money       amber columns: the yearly fiscal shortfall of each area
//   Act 2 Disruption  the digging season replayed on real roads; rain; the flood at 31 May
//   Act 3 Time        00:30: trips from each area to 20 night-shift workplaces; stranded ones die halfway
//   Finale            every area's bill as one stacked column: money + digging + night commute
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { addDays, daysBetween, fmtDateY, inr, num } from '../digonce/data'
import type { DigWorld, LngLat } from '../digonce/data'

export interface CityHex {
  h3_id: string; ring: LngLat[]; ward: string
  /** false where the transit pipeline found no stop within walking distance (e.g. the national park) */
  served: boolean
  /** true where the money and digging layers have real numbers (Invisible Bill row exists) */
  measured: boolean
  /** ₹ per year from the Invisible Bill (dig = money re-spent on repeat digging) */
  fiscal: number; dig: number; transit: number
  sites: { name: string; min0030: number | null }[]
}
export interface CitySite { name: string; lnglat: LngLat }

const COL = { fiscal: '#F5B942', dig: '#F08A45', transit: '#EF5350', good: '#43C98B', flood: '#3FA7DC' }
const T = { open: 2.6, money: 7.6, dig: 16.4, night: 22.6, end: 27.5 }
const ACT_AT: Record<string, number> = { open: 0, money: T.open, dig: T.money, rain: T.money, night: T.dig, bill: T.night + 0.2 }
const SEASON_END = '2027-06-25'
const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1)
const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a))
const smooth = (x: number) => x * x * (3 - 2 * x)

type Ref = React.RefObject<number>
interface Scene { dig: DigWorld; hexes: CityHex[]; sites: CitySite[] }

/** Frames every ward on the map: the scene is about 150 units across, whatever the area covered. */
const ProjCtx = { bbox: [72.84, 19.05, 72.91, 19.14] as [number, number, number, number] }
function useProjector(_dig: DigWorld) {
  return useMemo(() => {
    const [x0, y0, x1, y1] = ProjCtx.bbox
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
    const mx = Math.cos((cy * Math.PI) / 180) * 111_320, my = 110_540
    const span = Math.max((x1 - x0) * mx, (y1 - y0) * my)
    const u = Math.max(100, span / 150) // metres per scene unit
    return (p: LngLat): [number, number] => [((p[0] - cx) * mx) / u, (-(p[1] - cy) * my) / u]
  }, [_dig])
}

// ------------------------------------------------------------------------------------ the city
function Network({ s, night }: { s: Scene; night: Ref }) {
  const proj = useProjector(s.dig)
  const roadMat = useRef<THREE.LineBasicMaterial>(null), hexMat = useRef<THREE.LineBasicMaterial>(null)
  const [roads, hexes] = useMemo(() => {
    const r: number[] = []
    for (const road of s.dig.roads) for (const path of road.paths) for (let i = 0; i < path.length - 1; i++) {
      const a = proj(path[i]), b = proj(path[i + 1]); r.push(a[0], 0.01, a[1], b[0], 0.01, b[1])
    }
    const h: number[] = []
    for (const hx of s.hexes) for (let i = 0; i < hx.ring.length - 1; i++) {
      const a = proj(hx.ring[i]), b = proj(hx.ring[i + 1]); h.push(a[0], 0.005, a[1], b[0], 0.005, b[1])
    }
    const g1 = new THREE.BufferGeometry(); g1.setAttribute('position', new THREE.Float32BufferAttribute(r, 3))
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(h, 3))
    return [g1, g2]
  }, [s, proj])
  useFrame(() => {
    const n = night.current ?? 0
    if (roadMat.current) roadMat.current.opacity = 0.55 - 0.3 * n
    if (hexMat.current) hexMat.current.opacity = 0.5 + 0.2 * n
  })
  return (
    <group>
      <lineSegments geometry={roads}><lineBasicMaterial ref={roadMat} color="#3a5466" transparent opacity={0.55} /></lineSegments>
      <lineSegments geometry={hexes}><lineBasicMaterial ref={hexMat} color="#2a4256" transparent opacity={0.5} /></lineSegments>
    </group>
  )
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
    p.y += 0.02 + 0.25 * vOpen * (1.0 - vAge);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`
const trenchFrag = /* glsl */ `
  uniform float uTime; uniform float uFade;
  varying float vOpen; varying float vDone; varying float vClash; varying float vFlood; varying float vAge;
  void main() {
    vec3 ember = mix(vec3(0.95, 0.54, 0.27), vec3(1.0, 0.72, 0.1), vClash);
    vec3 flood = vec3(0.25, 0.66, 0.86) * (1.4 + 0.6 * sin(uTime * 5.0));
    vec3 c = mix(ember * (1.6 + 1.4 * vClash), flood, vFlood);
    float a = max(vOpen, vFlood);
    c = mix(vec3(0.30, 0.36, 0.40), c, a);
    float alpha = max(a, vDone * 0.45) * uFade;
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(c, alpha);
  }`

function Trenches({ s, day, fade, cutDay }: { s: Scene; day: Ref; fade: Ref; cutDay: number }) {
  const proj = useProjector(s.dig)
  const mat = useRef<THREE.ShaderMaterial>(null)
  const geom = useMemo(() => {
    const pos: number[] = [], st: number[] = [], en: number[] = [], cl: number[] = [], fl: number[] = []
    const s0 = s.dig.summary.season_start, half = 0.16
    for (const p of s.dig.current) {
      const a0 = daysBetween(s0, p.start)
      const a1 = p.status === 'overdue' ? 9999 : daysBetween(s0, p.planned_end) + Math.round(p.duration_d * 0.35)
      for (const path of p.paths) for (let i = 0; i < path.length - 1; i++) {
        const [ax, az] = proj(path[i]), [bx, bz] = proj(path[i + 1])
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1
        const nx = (-dz / L) * half, nz = (dx / L) * half
        const quad = [ax + nx, az + nz, ax - nx, az - nz, bx + nx, bz + nz, bx - nx, bz - nz]
        for (const k of [0, 1, 2, 2, 1, 3]) { pos.push(quad[k * 2], 0, quad[k * 2 + 1]); st.push(a0); en.push(a1); cl.push(p.cluster ? 1 : 0); fl.push(p.p_open_cutoff >= 0.5 ? 1 : 0) }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aStart', new THREE.Float32BufferAttribute(st, 1))
    g.setAttribute('aEnd', new THREE.Float32BufferAttribute(en, 1))
    g.setAttribute('aClash', new THREE.Float32BufferAttribute(cl, 1))
    g.setAttribute('aFlood', new THREE.Float32BufferAttribute(fl, 1))
    return g
  }, [s, proj])
  const uniforms = useMemo(() => ({ uDay: { value: 0 }, uCut: { value: cutDay }, uTime: { value: 0 }, uFade: { value: 1 } }), [cutDay])
  useFrame((st) => {
    if (!mat.current) return
    mat.current.uniforms.uDay.value = day.current ?? 0
    mat.current.uniforms.uFade.value = fade.current ?? 1
    mat.current.uniforms.uTime.value = st.clock.elapsedTime
  })
  return (
    <mesh geometry={geom}>
      <shaderMaterial ref={mat} vertexShader={trenchVert} fragmentShader={trenchFrag} uniforms={uniforms} transparent depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  )
}

// ------------------------------------------------------------------------------- the bill columns
/** One instanced prism per area and per cost. Money alone in act 1; all three stacked in the finale. */
function Columns({ s, money, stack }: { s: Scene; money: Ref; stack: Ref }) {
  const proj = useProjector(s.dig)
  const refs = { fiscal: useRef<THREE.InstancedMesh>(null), dig: useRef<THREE.InstancedMesh>(null), transit: useRef<THREE.InstancedMesh>(null) }
  const items = useMemo(() => s.hexes.map((h) => {
    const pts = h.ring.slice(0, -1).map(proj)
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length
    const r = Math.max(...pts.map((p) => Math.hypot(p[0] - cx, p[1] - cz)))
    return { cx, cz, r, ang: Math.atan2(pts[0][1] - cz, pts[0][0] - cx), f: h.fiscal, d: h.dig, t: h.transit }
  }), [s, proj])
  const scale = useMemo(() => 15 / Math.max(1, ...items.map((i) => i.f + i.d + i.t)), [items])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame(() => {
    const mk = money.current ?? 0, sk = stack.current ?? 0
    items.forEach((it, i) => {
      const stagger = (i % 9) * 0.06
      const eF = smooth(clamp01(Math.max(mk, sk) * 1.5 - stagger))
      const eS = smooth(clamp01(sk * 1.5 - stagger))
      const hF = it.f * scale * eF, hD = it.d * scale * eS, hT = it.t * scale * eS
      const seg: [keyof typeof refs, number, number][] = [['fiscal', 0, hF], ['dig', hF, hD], ['transit', hF + hD, hT]]
      for (const [k, base, h] of seg) {
        const m = refs[k].current
        if (!m) continue
        const hh = Math.max(h, 0.0001)
        dummy.position.set(it.cx, base + hh / 2, it.cz)
        dummy.rotation.set(0, -it.ang + Math.PI / 6, 0)
        dummy.scale.set(it.r * 0.56, hh, it.r * 0.56)
        dummy.updateMatrix()
        m.setMatrixAt(i, dummy.matrix)
      }
    })
    for (const k of Object.keys(refs) as (keyof typeof refs)[]) {
      const m = refs[k].current
      if (!m) continue
      m.instanceMatrix.needsUpdate = true
      m.visible = k === 'fiscal' ? Math.max(mk, sk) > 0.001 : sk > 0.001
    }
  })
  return (
    <group>
      {(['fiscal', 'dig', 'transit'] as const).map((k) => (
        <instancedMesh key={k} ref={refs[k]} args={[undefined, undefined, items.length]} visible={false}>
          <cylinderGeometry args={[1, 1, 1, 6]} />
          <meshStandardMaterial color={COL[k]} emissive={COL[k]} emissiveIntensity={0.55} transparent opacity={0.62} roughness={0.45} depthWrite={false} />
        </instancedMesh>
      ))}
    </group>
  )
}

// --------------------------------------------------------------------------------- night arcs
const arcVert = /* glsl */ `
  attribute float aT; attribute float aKind; attribute float aDelay;
  uniform float uP;
  varying float vT; varying float vKind; varying float vHead;
  void main() {
    float local = clamp((uP - aDelay) / 0.55, 0.0, 1.0);
    float reach = mix(1.0, 0.46, aKind);
    vHead = local * reach;
    vT = aT; vKind = aKind;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`
const arcFrag = /* glsl */ `
  uniform float uFade;
  varying float vT; varying float vKind; varying float vHead;
  void main() {
    if (vT > vHead) discard;
    vec3 good = vec3(0.26, 0.79, 0.55), bad = vec3(0.94, 0.33, 0.31);
    vec3 c = mix(good, bad, vKind);
    float head = smoothstep(vHead - 0.08, vHead, vT);
    float a = (0.25 + 0.75 * head) * uFade;
    gl_FragColor = vec4(c * (1.0 + 1.6 * head), a);
  }`

function NightArcs({ s, night, p }: { s: Scene; night: Ref; p: Ref }) {
  const proj = useProjector(s.dig)
  const mat = useRef<THREE.ShaderMaterial>(null)
  const beacons = useRef<THREE.InstancedMesh>(null)
  const { geom, sitePts } = useMemo(() => {
    const site = new Map(s.sites.map((x) => [x.name, proj(x.lnglat)]))
    const pos: number[] = [], at: number[] = [], kind: number[] = [], del: number[] = []
    let seed = 11
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const ranked = [...s.hexes].sort((a, b) => b.sites.filter((x) => x.min0030 == null).length - a.sites.filter((x) => x.min0030 == null).length)
    ranked.forEach((h, rank) => {
      const pts = h.ring.slice(0, -1).map(proj)
      const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cz = pts.reduce((a, q) => a + q[1], 0) / pts.length
      if (!h.served) return // empty land (no stop within walking distance): not "stranded"
      const stranded = h.sites.filter((x) => x.min0030 == null && site.has(x.name))
      const ok = h.sites.filter((x) => x.min0030 != null && x.min0030 <= 60 && site.has(x.name))
      const pick = [...stranded.slice(0, rank < 30 ? 3 : 1).map((x) => [x, 1] as const), ...ok.slice(0, rank % 2 ? 1 : 2).map((x) => [x, 0] as const)]
      for (const [x, k] of pick) {
        const [sx, sz] = site.get(x.name)!
        const dist = Math.hypot(sx - cx, sz - cz), peak = 1.5 + dist * 0.16
        const d0 = rnd() * 0.4
        const N = 36
        for (let i = 0; i < N; i++) for (const j of [i, i + 1]) {
          const t = j / N
          pos.push(cx + (sx - cx) * t, 0.2 + peak * 4 * t * (1 - t), cz + (sz - cz) * t)
          at.push(t); kind.push(k); del.push(d0)
        }
      }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1))
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1))
    g.setAttribute('aDelay', new THREE.Float32BufferAttribute(del, 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 600)
    return { geom: g, sitePts: [...site.values()] }
  }, [s, proj])
  const uniforms = useMemo(() => ({ uP: { value: 0 }, uFade: { value: 0 } }), [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame((st) => {
    const n = night.current ?? 0
    if (mat.current) { mat.current.uniforms.uP.value = p.current ?? 0; mat.current.uniforms.uFade.value = n }
    const b = beacons.current
    if (!b) return
    sitePts.forEach(([x, z], i) => {
      const h = 0.001 + n * (3.2 + Math.sin(st.clock.elapsedTime * 2 + i) * 0.4)
      dummy.position.set(x, h / 2, z); dummy.scale.set(0.35, h, 0.35); dummy.updateMatrix(); b.setMatrixAt(i, dummy.matrix)
    })
    b.instanceMatrix.needsUpdate = true
    b.visible = n > 0.01
  })
  return (
    <group>
      <lineSegments geometry={geom} frustumCulled={false}>
        <shaderMaterial ref={mat} vertexShader={arcVert} fragmentShader={arcFrag} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </lineSegments>
      <instancedMesh ref={beacons} args={[undefined, undefined, sitePts.length]} visible={false}>
        <cylinderGeometry args={[1, 1, 1, 8]} />
        <meshBasicMaterial color="#E6EDF6" toneMapped={false} />
      </instancedMesh>
    </group>
  )
}

// -------------------------------------------------------------------------- weather, light, camera
const rainVert = /* glsl */ `
  attribute vec4 aDrop; attribute float aTip;
  uniform float uTime; uniform float uIntensity;
  varying float vA; varying float vTip;
  void main() {
    float y = mod(aDrop.z - uTime * aDrop.w, 60.0);
    vec3 p = vec3(aDrop.x + aTip * 0.25, y + aTip * (0.9 + aDrop.w * 0.02), aDrop.y);
    vA = step(fract(aDrop.x * 13.37 + aDrop.y * 7.1), uIntensity);
    vTip = aTip;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`
const rainFrag = /* glsl */ `
  varying float vA; varying float vTip;
  void main() { if (vA < 0.5) discard; gl_FragColor = vec4(0.62, 0.78, 0.88, 0.18 + 0.32 * vTip); }`

function Rain({ intensity }: { intensity: Ref }) {
  const mat = useRef<THREE.ShaderMaterial>(null)
  const geom = useMemo(() => {
    const drop: number[] = [], tip: number[] = [], pos: number[] = []
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 14000; i++) {
      const x = (rnd() - 0.5) * 170, z = (rnd() - 0.5) * 170, ph = rnd() * 60, sp = 22 + rnd() * 18
      for (const t of [0, 1]) { drop.push(x, z, ph, sp); tip.push(t); pos.push(0, 0, 0) }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aDrop', new THREE.Float32BufferAttribute(drop, 4))
    g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 30, 0), 200)
    return g
  }, [])
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uIntensity: { value: 0 } }), [])
  useFrame((st) => {
    if (!mat.current) return
    mat.current.uniforms.uTime.value = st.clock.elapsedTime
    mat.current.uniforms.uIntensity.value = intensity.current ?? 0
  })
  return (
    <lineSegments geometry={geom} frustumCulled={false}>
      <shaderMaterial ref={mat} vertexShader={rainVert} fragmentShader={rainFrag} uniforms={uniforms} transparent depthWrite={false} />
    </lineSegments>
  )
}

function Water({ level }: { level: Ref }) {
  const m = useRef<THREE.Mesh>(null)
  useFrame((st) => {
    if (!m.current) return
    const l = level.current ?? 0
    m.current.position.y = -0.6 + l * 0.75 + Math.sin(st.clock.elapsedTime * 1.3) * 0.01
    ;(m.current.material as THREE.MeshStandardMaterial).opacity = 0.1 + Math.min(l, 1) * 0.55
  })
  return (
    <mesh ref={m} rotation-x={-Math.PI / 2} position={[0, -0.6, 0]}>
      <planeGeometry args={[500, 500]} />
      <meshStandardMaterial color="#1f6f99" emissive="#0d3550" emissiveIntensity={0.6} transparent opacity={0.1} roughness={0.06} metalness={0.6} depthWrite={false} />
    </mesh>
  )
}

function Lights({ night }: { night: Ref }) {
  const amb = useRef<THREE.AmbientLight>(null), dir = useRef<THREE.DirectionalLight>(null)
  useFrame(() => {
    const n = night.current ?? 0
    if (amb.current) amb.current.intensity = 0.38 - 0.22 * n
    if (dir.current) dir.current.intensity = 0.65 - 0.45 * n
  })
  return <><ambientLight ref={amb} intensity={0.38} /><directionalLight ref={dir} position={[30, 60, 20]} intensity={0.65} color="#9fc3dc" /></>
}

/** Camera keyframes per act: [time, angle, radius, height, lookZ] */
const KEYS: [number, number, number, number, number][] = [
  [0, -0.6, 128, 104, 0], [T.open, -0.5, 118, 92, 0], [5.5, -0.3, 96, 70, 0],
  [10.5, 0.05, 66, 44, 0], [T.dig, 0.25, 56, 36, 0], [19.5, 0.5, 150, 96, 22],
  [T.night, 0.42, 150, 96, 22], [25.5, 0.18, 118, 80, 4], [T.end + 2, 0.12, 112, 76, 4],
]
function Director({ el }: { el: Ref }) {
  const { camera } = useThree()
  useFrame((st) => {
    const t = el.current ?? 0
    let i = 0
    while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++
    const a = KEYS[i], b = KEYS[i + 1]
    const k = smooth(clamp01((t - a[0]) / (b[0] - a[0])))
    const [ang, r, h, lz] = [1, 2, 3, 4].map((j) => a[j] + (b[j] - a[j]) * k)
    const sway = Math.sin(st.clock.elapsedTime * 0.08) * 0.03
    // the copy sits on the left, so aim left of the city's centre and let the city frame to the right
    const lx = -0.16 * r
    camera.position.set(Math.sin(ang + sway) * r + lx, h, Math.cos(ang + sway) * r + lz)
    camera.lookAt(lx, 0, lz)
  })
  return null
}

// --------------------------------------------------------------------------------- the sequence
interface Props {
  dig: DigWorld; hexes: CityHex[]; sites: CitySite[]
  totals: { fiscal: number; dig: number; transit: number }
  reduced: boolean; onEnter: () => void; onEnterDig?: () => void
}
type Act = 'open' | 'money' | 'dig' | 'rain' | 'night' | 'bill'

export default function CityIntro({ dig, hexes, sites, totals, reduced, onEnter, onEnterDig }: Props) {
  const s: Scene = useMemo(() => {
    const xs = hexes.flatMap((h) => h.ring.map((p) => p[0])), ys = hexes.flatMap((h) => h.ring.map((p) => p[1]))
    if (xs.length) ProjCtx.bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    return { dig, hexes, sites }
  }, [dig, hexes, sites])
  const wardCount = useMemo(() => new Set(hexes.map((h) => h.ward)).size, [hexes])
  const measuredWards = useMemo(() => new Set(hexes.filter((h) => h.measured).map((h) => h.ward)).size, [hexes])
  const digWards = useMemo(() => new Set(hexes.filter((h) => h.dig > 0).map((h) => h.ward)).size, [hexes])
  const inWards = (n: number) => (n === wardCount ? `across all ${wardCount} wards` : `in the ${n} measured wards`)
  const S = dig.summary, K = S.kpis
  const cutDay = daysBetween(S.season_start, S.cutoff)
  const seasonLen = daysBetween(S.season_start, SEASON_END)
  const el = useRef(reduced ? T.end + 2 : 0)
  const money = useRef(0), stack = useRef(reduced ? 1 : 0), day = useRef(reduced ? seasonLen : 0)
  const rain = useRef(0), water = useRef(0), fade = useRef(reduced ? 0.25 : 1), night = useRef(reduced ? 0.35 : 0), arcP = useRef(reduced ? 1 : 0)
  const [hud, setHud] = useState<{ act: Act; date: string; open: number; km: number }>({ act: reduced ? 'bill' : 'open', date: S.season_start, open: 0, km: 0 })
  const [leaving, setLeaving] = useState(false)
  const [run, setRun] = useState(0)
  const start = useRef<number | null>(null)

  const trips = useMemo(() => {
    let all = 0, dead = 0
    for (const h of hexes) if (h.served) for (const x of h.sites) { all++; if (x.min0030 == null) dead++ }
    return { pct: all ? Math.round((dead / all) * 100) : 0, dead, all }
  }, [hexes])
  const total = totals.fiscal + totals.dig + totals.transit

  useEffect(() => {
    if (reduced) return
    let raf = 0, last = 0
    const tick = (now: number) => {
      if (start.current === null) start.current = now
      const t = (now - start.current) / 1000
      el.current = t
      money.current = smooth(ramp(t, T.open, T.open + 2)) * (1 - smooth(ramp(t, T.money, T.money + 1.1)))
      day.current = ramp(t, T.money + 0.4, T.dig - 0.4) * seasonLen
      const inDig = t >= T.money && t < T.dig + 1.2
      rain.current = t < T.money ? 0.05 : inDig ? 0.08 + 0.92 * Math.pow(Math.min(day.current / cutDay, 1), 3) * (1 - ramp(t, T.dig, T.dig + 1.2)) : 0
      water.current = clamp01((day.current - cutDay) / 18) * (1 - ramp(t, T.dig + 0.3, T.dig + 2.2))
      fade.current = 1 - 0.75 * ramp(t, T.dig, T.dig + 1.5)
      night.current = smooth(ramp(t, T.dig, T.dig + 1.6)) * (1 - 0.65 * ramp(t, T.night, T.night + 1.5))
      arcP.current = ramp(t, T.dig + 1.2, T.night - 0.6)
      stack.current = ramp(t, T.night + 0.2, T.night + 3)
      if (now - last > 90) {
        last = now
        const date = addDays(S.season_start, Math.round(day.current))
        const open = dig.current.filter((p) => p.start <= date && (p.status === 'overdue' || addDays(p.planned_end, Math.round(p.duration_d * 0.35)) >= date))
        const act: Act = t < T.open ? 'open' : t < T.money ? 'money' : t < T.dig ? (date >= S.cutoff ? 'rain' : 'dig') : t < T.night ? 'night' : 'bill'
        setHud({ act, date, open: open.length, km: open.reduce((a, p) => a + p.length_m, 0) / 1000 })
      }
      raf = requestAnimationFrame(tick) // keeps running so scrolling back to an earlier act works
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [reduced, dig, S, cutDay, seasonLen, run])

  // scroll, arrow keys or the act chips move between acts (the story still plays on its own)
  const jump = (at: number) => { if (reduced) return; start.current = performance.now() - at * 1000 }
  useEffect(() => {
    if (reduced) return
    const stops = [0, T.open, T.money, T.dig, T.night + 0.2]
    let lastMove = 0
    const step = (dir: 1 | -1) => {
      const now = performance.now()
      if (now - lastMove < 650) return
      lastMove = now
      const t = el.current
      const next = dir > 0 ? stops.find((x) => x > t + 0.3) : [...stops].reverse().find((x) => x < t - 1.2)
      if (next !== undefined) start.current = now - next * 1000
    }
    const onWheel = (e: WheelEvent) => { if (Math.abs(e.deltaY) > 8) step(e.deltaY > 0 ? 1 : -1) }
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); step(1) }
      if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); step(-1) }
    }
    window.addEventListener('wheel', onWheel, { passive: true })
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('wheel', onWheel); window.removeEventListener('keydown', onKey) }
  }, [reduced])

  const enter = () => { setLeaving(true); setTimeout(onEnter, 650) }
  const enterDig = () => { setLeaving(true); setTimeout(onEnterDig ?? onEnter, 650) }
  const replay = () => { start.current = null; el.current = 0; money.current = 0; stack.current = 0; day.current = 0; water.current = 0; night.current = 0; arcP.current = 0; fade.current = 1; setRun((r) => r + 1) }

  const COPY: Record<Act, [React.ReactNode, string]> = {
    open: ['Every city pays a bill nobody sends.', `${wardCount} wards of Mumbai, from Govandi to Borivali. Three hidden costs, finally on one page.`],
    money: ['Money: roads that don\'t pay for themselves.', `${inr(totals.fiscal)} a year ${inWards(measuredWards)}: the gap between what areas pay in property tax and what their roads cost to keep up.${measuredWards < wardCount ? ` The other ${wardCount - measuredWards} wards are still being measured.` : ''}`],
    dig: ['Disruption: the same road, dug again and again.', `${K.permits_this_season} digging permits this season, ${K.trench_km} km of trench. ${K.clusters} roads get cut two to six times in a few months.`],
    rain: [<span className="hazard-text">Then the rain comes.</span>, `${Math.round(K.expected_open_on_cutoff)} digs are likely still open on ${fmtDateY(S.cutoff)}: ${num(K.expected_open_m_on_cutoff)} m of trench filling with water.`],
    night: ['Time: at 00:30, the city stops for night workers.', `Across all ${wardCount} wards, ${trips.pct}% of trips to ${sites.length} night-shift workplaces can't be made by bus, train or metro. Autos and lost hours cost ${inr(totals.transit)} a year ${inWards(measuredWards)}.`],
    bill: ['The Invisible Bill.', `${inr(total)} a year so far, paid by people who never see it itemised. Repeat digging is counted only in the ${digWards} wards with permit data; the rest are still being measured.`],
  }
  const [title, sub] = COPY[hud.act]
  const ACTS: [Act[], string, string][] = [[['money'], 'Money', COL.fiscal], [['dig', 'rain'], 'Disruption', COL.dig], [['night'], 'Time', COL.transit]]
  const clock = hud.act === 'open' ? 'Mumbai' : hud.act === 'money' ? inr(totals.fiscal) : hud.act === 'night' ? '00:30' : hud.act === 'bill' ? inr(total) : fmtDateY(hud.date)
  const clockSub = hud.act === 'open' ? `${wardCount} wards · ${hexes.length} hexagons` : hud.act === 'money' ? 'a year · fiscal shortfall' : hud.act === 'night' ? `${num(trips.dead)} of ${num(trips.all)} trips impossible` : hud.act === 'bill' ? 'a year · money + digging + time' : `${hud.open} trenches open · ${hud.km.toFixed(1)} km of road dug up`

  return (
    <div className={`cityi${leaving ? ' leaving' : ''}`} role="region" aria-label="The Invisible Bill, opening sequence">
      <Canvas dpr={[1, 1.6]} camera={{ fov: 42, near: 0.5, far: 900, position: [0, 104, 128] }} gl={{ antialias: true }}>
        <color attach="background" args={['#0A1018']} />
        <fogExp2 attach="fog" args={['#0A1018', 0.0072]} />
        <Lights night={night} />
        <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, 0]}>
          <planeGeometry args={[600, 600]} />
          <meshStandardMaterial color="#0D1720" roughness={0.35} metalness={0.4} />
        </mesh>
        <Network s={s} night={night} />
        <Trenches s={s} day={day} fade={fade} cutDay={cutDay} />
        <Water level={water} />
        <Columns s={s} money={money} stack={stack} />
        <NightArcs s={s} night={night} p={arcP} />
        <Rain intensity={rain} />
        <Director el={el} />
        <EffectComposer>
          <Bloom intensity={1.2} luminanceThreshold={0.55} luminanceSmoothing={0.2} mipmapBlur />
          <Vignette eskil={false} offset={0.22} darkness={0.75} />
        </EffectComposer>
      </Canvas>

      <div className={`ci-clock${hud.act === 'rain' ? ' flood' : ''}`} aria-live="off" style={{ color: hud.act === 'money' ? COL.fiscal : hud.act === 'night' ? COL.transit : undefined }}>
        {clock}
        <small>{clockSub}</small>
        <div className="ci-acts">
          {ACTS.map(([acts, label, c]) => {
            const on = acts.includes(hud.act) || hud.act === 'bill'
            return <button key={label} onClick={() => jump(ACT_AT[acts[0]])} title={`Jump to ${label}`} style={{ color: on ? c : undefined, borderColor: on ? c : undefined }}>{label}</button>
          })}
        </div>
      </div>
      <div className="ci-copy">
        <div className="ci-line" key={hud.act}>{title}</div>
        <p className="ci-sub">{sub}</p>
        {hud.act === 'bill' && (
          <>
            <div className="ci-bill">
              <div className="ci-bill-items">
                <span><i style={{ background: COL.fiscal }} />Roads that don't pay for themselves <b>{inr(totals.fiscal)}</b></span>
                <span><i style={{ background: COL.dig }} />Roads dug again and again <b>{inr(totals.dig)}</b></span>
                <span><i style={{ background: COL.transit }} />Night workers paying for autos and lost hours <b>{inr(totals.transit)}</b></span>
              </div>
            </div>
            <div className="ci-actions">
              <button className="btn-primary" onClick={enter} autoFocus>Open the city's bill</button>
              {onEnterDig && <button className="btn-quiet" onClick={enterDig}>See the digging</button>}
              <button className="btn-quiet" onClick={replay}>Replay</button>
            </div>
          </>
        )}
      </div>
      {hud.act !== 'bill' && <button className="ci-skip" onClick={enter}>Skip intro</button>}
      {!reduced && hud.act !== 'bill' && <div className="ci-hint">Scroll or ← → to move between acts</div>}
    </div>
  )
}
