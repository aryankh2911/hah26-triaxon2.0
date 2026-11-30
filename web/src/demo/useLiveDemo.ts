import { useCallback, useEffect, useRef, useState } from 'react'
import type { LayerId, TimeKey, WardCode } from '../types'
import type { CameraCommand } from '../map/MapView'
import type { WhatIfSettings } from '../components/WhatIfPanel'

export type Panel = 'why' | 'whatif'
export type Overlay = 'title' | 'closing' | null

export interface DemoCaption {
  step: number
  total: number
  title: string
  body?: string
  ms: number
}

/** The pieces of UI state the demo is allowed to drive. */
export interface DemoUI {
  layer: LayerId
  time: TimeKey
  selected: string | null
  panel: Panel
  whatIf: WhatIfSettings
  /** transit network overlay on the map */
  net: { rail: boolean; bus: boolean }
  /** 3D extrusion of the hexagons */
  view3d: boolean
}

export interface DemoActions {
  getUI: () => DemoUI
  setUI: (ui: Partial<DemoUI>) => void
  camera: (kind: CameraCommand['kind'], target?: string) => void
  highlightWard: (w: WardCode | null) => void
  dim: (on: boolean) => void
  emphasis: (key: string | null) => void
  overlay: (o: Overlay) => void
  /** dig-once beats (optional): open a clash receipt, merge it, show a dig tab, or reset */
  dig?: (cmd: DigCmd) => void
}

export type DigCmd = { kind: 'clash'; id: string } | { kind: 'merge'; id: string } | { kind: 'tab'; tab: 'record' | 'clashes' } | { kind: 'reset' }

export interface DemoFacts {
  /** worst hexagon at 00:30 from the real data, or null if it cannot be identified */
  worstHex: string | null
  worstWard: WardCode | null
  worstArea: string | null
  worstNear: string | null
  worstUnreachable: number | null
  worstTotal: number | null
  unreachablePct0030: number | null
  middayMedian: number | null
  digIsPlaceholder: boolean
  hexCount: number
  siteCount: number
  /** short area names, e.g. "Andheri East, Kurla, Govandi / Mankhurd" */
  areaList: string
  hasNetwork: boolean
  /** dig-once story, when its detail files are loaded */
  dig: null | {
    reSpent: string
    clashes: number
    top: { id: string; road: string; times: number; days: number; saves: string; closureDays: number }
    tenderRoads: number
    tenders: number
  }
}

class Aborted extends Error {}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new Aborted())
    const t = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => { clearTimeout(t); reject(new Aborted()) }, { once: true })
  })

export function useLiveDemo(actions: DemoActions, facts: DemoFacts) {
  const [running, setRunning] = useState(false)
  const [caption, setCaption] = useState<DemoCaption | null>(null)
  const ctrl = useRef<AbortController | null>(null)
  const act = useRef(actions)
  act.current = actions
  const f = useRef(facts)
  f.current = facts

  const exit = useCallback(() => ctrl.current?.abort(), [])

  const start = useCallback(() => {
    if (ctrl.current) return // already running: ignore repeated clicks
    const c = new AbortController()
    ctrl.current = c
    const a = act.current
    const snapshot = a.getUI()
    setRunning(true)

    const run = async (signal: AbortSignal) => {
      const F = f.current
      const steps: { title: string; body?: string; ms: number; run: () => void }[] = [
        {
          title: 'The Invisible Bill', ms: 3500,
          run: () => { a.overlay('title'); a.setUI({ layer: 'combined', selected: null, panel: 'why', view3d: false }); a.camera('fit') },
        },
        {
          title: 'One map. Three hidden costs.', body: `${F.hexCount} neighbourhoods across ${F.areaList}, scored by the team pipelines.`, ms: 2800,
          run: () => a.overlay(null),
        },
        {
          title: 'Money', body: "Areas that earn too little property tax to pay for the roads they need.", ms: 2200,
          run: () => a.setUI({ layer: 'fiscal' }),
        },
        ...(F.dig && a.dig ? [
          {
            title: `Disruption: ${F.dig.reSpent} re-spent`, body: `${F.dig.clashes} stretches dug two or more times within 90 days, by different agencies. Utility permits simulated on real roads; no ward publishes them.`, ms: 3600,
            run: () => { a.setUI({ layer: 'dig' }); a.dig!({ kind: 'tab', tab: 'clashes' }) },
          },
          {
            title: `${F.dig.top.road}: dug ${F.dig.top.times} times in ${F.dig.top.days} days`, body: 'Every agency opens the same road on its own permit, and each pays to resurface it.', ms: 3800,
            run: () => a.dig!({ kind: 'clash', id: F.dig!.top.id }),
          },
          {
            title: `Dig once: save ${F.dig.top.saves}`, body: `One shared trench, ${F.dig.top.closureDays} fewer days of closure, done before the monsoon.`, ms: 3600,
            run: () => a.dig!({ kind: 'merge', id: F.dig!.top.id }),
          },
          {
            title: `On record: ${F.dig.tenderRoads} roads in BMC tenders`, body: `BMC's own road-works tenders (${F.dig.tenders}) name every road due to be rebuilt in concrete. That's the list to check before anyone digs.`, ms: 3800,
            run: () => { a.dig!({ kind: 'tab', tab: 'record' }); a.camera('fit') },
          },
        ] : [{
          title: 'Disruption', body: F.digIsPlaceholder ? 'Roadworks that clash. Placeholder data until the dig-once layer lands.' : 'Roadworks that clash and could be merged before the monsoon.', ms: 2200,
          run: () => a.setUI({ layer: 'dig' }),
        }]),
        {
          title: "People's time · 11:00", body: F.middayMedian != null ? `At midday every job site is reachable. A typical trip takes ${Math.round(F.middayMedian)} minutes.` : 'At midday, the network works.', ms: 3200,
          run: () => { a.dig?.({ kind: 'reset' }); a.setUI({ layer: 'transit', time: '1100', net: { rail: true, bus: F.hasNetwork } }) },
        },
        {
          title: 'Now the night shift: 00:30', body: F.hasNetwork ? `Same ${F.siteCount} job sites. Watch the buses thin out and the stations go dark.` : `Same city, same ${F.siteCount} job sites — hospitals, the airport, IT parks, BKC.`, ms: 2600,
          run: () => a.setUI({ layer: 'transit', time: '0030' }),
        },
        {
          title: F.unreachablePct0030 != null ? `${Math.round(F.unreachablePct0030)}% of trips unreachable within 3 hours` : 'Trips become unreachable',
          body: 'No bus, train or metro gets these workers there; the alternative is a paid auto-rickshaw. Preliminary figures from community timetables.', ms: 4000,
          run: () => a.emphasis('unreachable'),
        },
        {
          title: F.worstArea ? `Worst hit: ${F.worstArea}` : 'Worst-hit area', body: F.worstNear ? `Around ${F.worstNear}, in ward ${F.worstWard}.` : undefined, ms: 3000,
          run: () => { a.emphasis(null); if (F.worstWard) { a.highlightWard(F.worstWard); a.dim(true); a.camera('ward', F.worstWard) } },
        },
        {
          title: F.worstUnreachable != null ? `${F.worstUnreachable} of ${F.worstTotal} job sites unreachable` : 'Most job sites unreachable',
          body: 'From the worst-served hexagons after midnight.', ms: 3500,
          run: () => a.emphasis('worst'),
        },
        {
          title: 'Why is this red?', body: 'The inspector explains the score in plain language, from this hexagon\'s own data.', ms: 3600,
          run: () => {
            a.emphasis(null)
            a.dim(false)
            if (F.worstHex) { a.setUI({ selected: F.worstHex, panel: 'why' }); a.camera('hex', F.worstHex) }
          },
        },
        {
          title: 'The reason behind the score', ms: 4200,
          run: () => a.emphasis('reason'),
        },
        {
          title: 'What if we fixed this?', body: 'Hypothetical: a night bus every 30 minutes. Demonstration model, labelled assumptions.', ms: 5200,
          run: () => {
            a.emphasis('whatif')
            a.highlightWard(null)
            a.setUI({ panel: 'whatif', whatIf: { interventionId: 'night-bus', param: 30, scope: 'hex', preview: true } })
          },
        },
        {
          title: 'All hidden costs', ms: 5200,
          run: () => {
            a.emphasis(null)
            a.setUI({ layer: 'combined', selected: null, panel: 'why' })
            a.camera('fit')
            a.overlay('closing')
          },
        },
      ]
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i]
        s.run()
        setCaption({ step: i + 1, total: steps.length, title: s.title, body: s.body, ms: s.ms })
        await sleep(s.ms, signal)
      }
    }

    run(c.signal)
      .catch((e) => { if (!(e instanceof Aborted)) console.error(e) })
      .finally(() => {
        ctrl.current = null
        a.overlay(null)
        a.emphasis(null)
        a.highlightWard(null)
        a.dim(false)
        a.dig?.({ kind: 'reset' })
        a.setUI(snapshot)
        a.camera('fit')
        setCaption(null)
        setRunning(false)
      })
  }, [])

  useEffect(() => {
    if (!running) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') exit() }
    // never block the viewer: any click outside the demo's own controls stops the demo and restores the view;
    // the click itself then lands on the restored dashboard
    const onPointer = (e: PointerEvent) => {
      if ((e.target as Element | null)?.closest?.('[data-demo-control]')) return
      exit()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointer, true)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer, true)
    }
  }, [running, exit])

  useEffect(() => () => ctrl.current?.abort(), [])

  return { running, caption, start, exit }
}
