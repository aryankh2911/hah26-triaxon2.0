import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import type { Map as MLMap } from 'maplibre-gl'
import type { AppData } from '../../types'
import { projectGeo, type ScreenGeo } from './geoOverlay'
import { Logo } from '../TopBar'

const BASE = `${import.meta.env.BASE_URL}intro/`

/** Photos in play order; captions/credits come from intro/credits.json (Wikimedia Commons metadata). */
const PHOTOS = [
  'mumbai-night-skyline.webp',
  'local-train-dadar.webp',
  'best-bus-andheri-east.webp',
  'traffic-linking-road-bandra.webp',
  'construction-bkc.webp',
  'mumbai-night-aerial.webp',
]

interface Credit { file: string; caption: string; author: string; license: string; source: string }

export interface IntroFacts {
  hexes: number
  wards: number
  sites: number
  nightPct: number | null
  moneyHexes: number
  moneySpread: number | null
  digPlaceholder: boolean
  /** h3 → 0..1 for each layer, from the real data (absent = no data) */
  money: Record<string, number>
  dig: Record<string, number>
  time: Record<string, number>
}

export type IntroStage = 'reveal-map' | 'tilt' | 'enter'

interface Props {
  data: AppData
  map: MLMap | null
  facts: IntroFacts
  onStage: (s: IntroStage) => void
  onDone: () => void
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function CinematicIntro({ data, map, facts, onStage, onDone }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const tl = useRef<gsap.core.Timeline | null>(null)
  const [geo, setGeo] = useState<ScreenGeo | null>(null)
  const [credits, setCredits] = useState<Credit[]>([])
  const [photo, setPhoto] = useState(0)
  const [phase, setPhase] = useState<'loading' | 'playing' | 'brand' | 'leaving'>('loading')
  const reduced = useRef(prefersReducedMotion())
  const cb = useRef({ onStage, onDone })
  cb.current = { onStage, onDone }

  useEffect(() => {
    fetch(BASE + 'credits.json').then((r) => r.json()).then(setCredits).catch(() => setCredits([]))
  }, [])

  // project the real geography once the live map underneath is ready (and on resize)
  useEffect(() => {
    if (!map) return
    let timer = 0
    // wait for the camera to settle (the dashboard re-fits the wards when the intro opens)
    const run = () => { window.clearTimeout(timer); timer = window.setTimeout(() => setGeo(projectGeo(map, data)), 250) }
    run()
    window.addEventListener('resize', run)
    return () => { window.clearTimeout(timer); window.removeEventListener('resize', run) }
  }, [map, data])

  const finish = (fromSkip: boolean) => {
    if (phase === 'leaving') return
    setPhase('leaving')
    tl.current?.kill()
    cb.current.onStage('enter')
    const el = root.current
    if (!el || fromSkip || reduced.current) { cb.current.onDone(); return }
    gsap.to(el, { opacity: 0, duration: 0.9, ease: 'power2.inOut', onComplete: () => cb.current.onDone() })
  }

  // Esc skips
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish(true) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // ---- the timeline -----------------------------------------------------------------------
  const geoRef = useRef<ScreenGeo | null>(null)
  geoRef.current = geo
  const geoAttached = useRef(false)
  const waitingForGeo = useRef(false)

  useLayoutEffect(() => {
    if (reduced.current) { setPhase('brand'); return }
    if (tl.current) return
    const q = gsap.utils.selector(root)
    setPhase('playing')
    const t = gsap.timeline({ defaults: { ease: 'power2.out' } })
    tl.current = t
    const show = (i: number, at: number, dur = 0.35) => {
      t.call(() => setPhoto(i), undefined, at)
      t.fromTo(q(`[data-photo="${i}"]`), { opacity: 0 }, { opacity: 1, duration: dur }, at)
    }
    const kenBurns = (i: number, at: number, len: number, from = 1.12, to = 1.0, x = '-2%') =>
      t.fromTo(q(`[data-photo="${i}"] img`), { scale: from, xPercent: 0 }, { scale: to, x, duration: len, ease: 'none' }, at)
    const lineIn = (sel: string, at: number) => t.fromTo(q(sel), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.8 }, at)
    const lineOut = (sel: string, at: number) => t.to(q(sel), { opacity: 0, y: -8, duration: 0.5, ease: 'power1.in' }, at)

    // 1 · Mumbai awakens (0–4 s)
    show(0, 0, 1.4); kenBurns(0, 0, 5)
    lineIn('[data-l="eyebrow1"]', 0.9)
    lineIn('[data-l="l1"]', 1.6)
    lineOut('[data-l="l1"]', 3.6); lineOut('[data-l="eyebrow1"]', 3.6)

    // 2 · The hidden problems (4–8 s): four quick, real scenes
    lineIn('[data-l="l2"]', 4.1)
    for (let k = 1; k <= 4; k++) {
      const at = 3 + k
      show(k, at, 0.25)
      kenBurns(k, at, 1.4, 1.1, 1.02, k % 2 ? '-1.5%' : '1.5%')
      t.fromTo(q(`[data-tag="${k}"]`), { opacity: 0, x: -8 }, { opacity: 1, x: 0, duration: 0.3 }, at + 0.1)
      t.to(q(`[data-tag="${k}"]`), { opacity: 0, duration: 0.2 }, at + 0.85)
      t.to(q(`[data-photo="${k - 1}"]`), { opacity: 0, duration: 0.25 }, at + 0.1)
    }
    t.fromTo(q('[data-l="scan"]'), { yPercent: -100, opacity: 0.0 }, { yPercent: 100, opacity: 0.55, duration: 4, ease: 'none' }, 4)
    lineOut('[data-l="l2"]', 7.7)

    // 3 · The city becomes data (8–13 s): the real wards and hexagons draw in over the aerial photo
    show(5, 8, 0.8); kenBurns(5, 8, 10, 1.15, 1.0, '0%')
    // the geography needs the live map's projection; if it isn't ready yet, hold here until it is
    t.call(() => {
      if (geoAttached.current) return
      if (geoRef.current) attach()
      else { waitingForGeo.current = true; t.pause() }
    }, undefined, 7.6)
    attachRef.current = () => { if (!geoAttached.current) { geoAttached.current = true; buildGeo(t, q, lineIn, lineOut) } }
    const attach = () => attachRef.current()
    return () => { t.kill(); tl.current = null; geoAttached.current = false; waitingForGeo.current = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const attachRef = useRef<() => void>(() => {})
  useEffect(() => {
    if (!geo || !waitingForGeo.current) return
    waitingForGeo.current = false
    attachRef.current()
    tl.current?.play()
  }, [geo])

  function buildGeo(
    t: gsap.core.Timeline, q: (s: string) => Element[],
    lineIn: (sel: string, at: number) => unknown, lineOut: (sel: string, at: number) => unknown,
  ) {
    t.to(q('[data-photo="4"]'), { opacity: 0, duration: 0.6 }, 8.2)
    t.to(q('[data-l="darken"]'), { opacity: 0.62, duration: 1.4 }, 8.8)
    lineIn('[data-l="eyebrow3"]', 8.6); lineIn('[data-l="l3"]', 8.9)
    t.fromTo(q('[data-g="grid"] path'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.3, stagger: 0.04, ease: 'power1.inOut' }, 9.1)
    t.fromTo(q('[data-g="grid"] text'), { opacity: 0 }, { opacity: 1, duration: 0.6, stagger: 0.04 }, 9.4)
    t.fromTo(q('[data-g="wards"] path'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.8, stagger: 0.12, ease: 'power2.inOut' }, 9.8)
    t.fromTo(q('[data-g="hexes"] path'), { opacity: 0 }, { opacity: 1, duration: 0.35, stagger: { amount: 1.4, from: 'random' } }, 11.0)
    lineOut('[data-l="l3"]', 12.6); lineOut('[data-l="eyebrow3"]', 12.6)
    t.to(q('[data-g="grid"]'), { opacity: 0.35, duration: 1 }, 12.6)

    // 4 · Three hidden costs (13–18 s), each filled from the real layer values
    const layer = (k: string, at: number, len: number) => {
      t.fromTo(q(`[data-g="${k}"]`), { opacity: 0 }, { opacity: 1, duration: 0.6 }, at)
      t.fromTo(q(`[data-layer="${k}"]`), { opacity: 0, x: -12 }, { opacity: 1, x: 0, duration: 0.6 }, at + 0.1)
      t.to(q(`[data-layer="${k}"]`), { opacity: 0, duration: 0.4 }, at + len - 0.3)
      if (k !== 'time') t.to(q(`[data-g="${k}"]`), { opacity: 0, duration: 0.5 }, at + len - 0.2)
    }
    layer('money', 13, 1.7); layer('dig', 14.7, 1.6); layer('time', 16.3, 1.8)

    // 5 · Actual digital Mumbai (18–23 s): the drawing becomes the live map, which tilts into 3D
    t.call(() => cb.current.onStage('reveal-map'), undefined, 17.7)
    t.to(q('[data-l="backdrop"]'), { opacity: 0, duration: 1.4, ease: 'power1.inOut' }, 18)
    t.to(q('[data-l="svg"]'), { opacity: 0, duration: 1.4, ease: 'power1.inOut' }, 18.2)
    t.fromTo(q('[data-l="veil"]'), { opacity: 0 }, { opacity: 1, duration: 1.2 }, 18)
    t.call(() => setPhoto(-1), undefined, 19) // photos gone: no photo credit to show
    t.call(() => cb.current.onStage('tilt'), undefined, 19.4)
    lineIn('[data-l="eyebrow5"]', 19.6); lineIn('[data-l="l5"]', 19.9)
    lineOut('[data-l="l5"]', 22.4); lineOut('[data-l="eyebrow5"]', 22.4)

    // 6 · Brand reveal (23 s →)
    t.call(() => setPhase('brand'), undefined, 22.9)
    t.fromTo(q('[data-l="scrim"]'), { opacity: 0 }, { opacity: 1, duration: 1.2 }, 23)
    t.fromTo(q('[data-b]'), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.9, stagger: 0.25 }, 23.2)
  }

  const credit = credits.find((c) => c.file === PHOTOS[photo])
  const fillGroup = (k: 'money' | 'dig' | 'time', color: string) => (
    <g data-g={k} opacity={0}>
      {geo?.hexes.map((h) => {
        const v = facts[k][h.h3]
        return v == null ? null : <path key={h.h3} d={h.d} fill={color} fillOpacity={0.12 + 0.78 * v} stroke="none" />
      })}
    </g>
  )
  const pct = facts.nightPct == null ? null : Math.round(facts.nightPct)

  return (
    <div ref={root} className="intro-root" role="dialog" aria-label="The Invisible Bill introduction">
      {/* photo backdrop: fades away in scene 5 to reveal the live map underneath */}
      <div data-l="backdrop" className="intro-backdrop">
        {PHOTOS.map((f, i) => (
          <div key={f} data-photo={i} className="intro-photo" style={{ opacity: reduced.current && i === 0 ? 1 : 0 }}>
            <img src={BASE + f} alt="" decoding="async" fetchPriority={i < 2 ? 'high' : 'low'} />
          </div>
        ))}
        <div className="intro-grade" />
        <div data-l="darken" className="intro-darken" />
        <div data-l="scan" className="intro-scan" />
        <div className="intro-grain" />
        <div className="intro-vignette" />
      </div>

      {/* the real geography, projected through the live map */}
      {geo && !reduced.current && (
        <svg data-l="svg" className="intro-svg" aria-hidden>
          <g data-g="grid">
            {geo.grid.map((g, i) => (
              <g key={i}>
                <path d={g.d} pathLength={1} strokeDasharray="1" strokeDashoffset="1" className="intro-grid-line" />
                <text x={g.lx} y={g.ly} className="intro-grid-label" opacity={0}>{g.label}</text>
              </g>
            ))}
          </g>
          {fillGroup('money', '#F5B942')}
          {fillGroup('dig', '#F08A45')}
          {fillGroup('time', '#36C5F0')}
          <g data-g="hexes">{geo.hexes.map((h) => <path key={h.h3} d={h.d} className="intro-hex" opacity={0} />)}</g>
          <g data-g="wards">{geo.wards.map((w) => <path key={w.ward} d={w.d} pathLength={1} strokeDasharray="1" strokeDashoffset="1" className="intro-ward" />)}</g>
        </svg>
      )}

      {/* words */}
      <div className="intro-copy">
        <div data-l="eyebrow1" className="intro-eyebrow" style={{ opacity: 0 }}>Mumbai · 19.08° N, 72.88° E</div>
        <div data-l="l1" className="intro-line" style={{ opacity: 0 }}>Every city keeps two sets of books.</div>
        <div data-l="l2" className="intro-line" style={{ opacity: 0 }}>One you can see.</div>
        <div data-l="eyebrow3" className="intro-eyebrow" style={{ opacity: 0 }}>BMC ward boundaries · H3 hexagons · {facts.hexes} cells</div>
        <div data-l="l3" className="intro-line" style={{ opacity: 0 }}>And one nobody sees.</div>
        <div data-layer="money" className="intro-layer" style={{ opacity: 0 }}>
          <span className="intro-layer-name" style={{ color: '#F5B942' }}>Money</span>
          <span>Who can't pay for the roads they need.{facts.moneySpread ? ` Tax raised per lane-km varies ${facts.moneySpread}× between neighbourhoods.` : ''}</span>
          <span className="intro-layer-note">{facts.moneyHexes} of {facts.hexes} hexagons have fiscal data so far</span>
        </div>
        <div data-layer="dig" className="intro-layer" style={{ opacity: 0 }}>
          <span className="intro-layer-name" style={{ color: '#F08A45' }}>Disruption</span>
          <span>Roadworks that clash and could be merged.</span>
          {facts.digPlaceholder && <span className="intro-layer-note">Placeholder data · dig-once layer not delivered yet</span>}
        </div>
        <div data-layer="time" className="intro-layer" style={{ opacity: 0 }}>
          <span className="intro-layer-name" style={{ color: '#36C5F0' }}>People's time</span>
          <span>{pct != null ? `At 00:30, ${pct}% of trips to ${facts.sites} job sites have no bus, train or metro within three hours.` : 'Who is stranded at 5am or after midnight.'}</span>
          <span className="intro-layer-note">Preliminary · community timetables, validate before quoting</span>
        </div>
      </div>

      {/* scene 5: the dashboard shows through; veil its side panels and caption inside the map area */}
      <div data-l="veil" className="intro-veil" style={{ opacity: 0 }}><div /><div /></div>
      <div className="intro-copy intro-copy-map">
        <div data-l="eyebrow5" className="intro-eyebrow" style={{ opacity: 0 }}>Not a model. The real grid.</div>
        <div data-l="l5" className="intro-line intro-line-sm" style={{ opacity: 0 }}>
          {facts.hexes} hexagons across {facts.wards} BMC wards. Height: share of night trips with no transit.
        </div>
      </div>

      {/* scene 2 location tags */}
      {[1, 2, 3, 4].map((k) => {
        const c = credits.find((x) => x.file === PHOTOS[k])
        return (
          <div key={k} data-tag={k} className="intro-tag" style={{ opacity: 0 }}>
            <span className="intro-tag-mark" />{c?.caption ?? ''}
          </div>
        )
      })}

      {/* brand reveal */}
      <div data-l="scrim" className="intro-scrim" style={{ opacity: reduced.current ? 1 : 0 }} />
      {(
        <div className="intro-brand" style={{ pointerEvents: phase === 'brand' || reduced.current ? 'auto' : 'none' }}>
          <div data-b className="flex justify-center" style={{ opacity: reduced.current ? 1 : 0 }}><Logo size={46} /></div>
          <h1 data-b className="intro-title" style={{ opacity: reduced.current ? 1 : 0 }}>THE INVISIBLE BILL</h1>
          <p data-b className="intro-tagline" style={{ opacity: reduced.current ? 1 : 0 }}>
            Cities don't fail because of what they spend.<br />They fail because of costs nobody sees.
          </p>
          <button data-b className="intro-enter" style={{ opacity: reduced.current ? 1 : 0 }} onClick={() => finish(false)} tabIndex={phase === 'brand' || reduced.current ? 0 : -1}>
            Enter the city <span aria-hidden>→</span>
          </button>
        </div>
      )}

      {/* chrome */}
      {phase !== 'brand' && phase !== 'leaving' && !reduced.current && (
        <button className="intro-skip" onClick={() => finish(true)}>Skip intro <kbd>Esc</kbd></button>
      )}
      {phase === 'loading' && !reduced.current && <div className="intro-loading">Loading Mumbai…</div>}
      {credit && phase !== 'leaving' && (
        <a className="intro-credit" href={credit.source} target="_blank" rel="noreferrer">
          Photo: {credit.author} · {credit.license} · Wikimedia Commons
        </a>
      )}
    </div>
  )
}
