// Transparent demonstration interventions for the What-If panel.
//
// These are NOT timetable simulations. Each one is a stated rule applied to the real per-site
// travel times in layer_transit.json, so judges can see exactly what was assumed.
// To plug in a real backend later, implement `SimulationEngine` (see simulate.ts) and swap it in.
import type { SiteTimes, TimeKey } from '../types'
import { WINDOW_MIN } from '../transit/accessibility'

export interface InterventionOption { value: number; label: string }

export interface Intervention {
  id: string
  name: string
  short: string
  /** departure time this intervention targets */
  time: TimeKey
  param: { label: string; options: InterventionOption[]; default: number }
  assumptions: (p: number) => string[]
  /** returns the simulated minutes for one site at `time`, or null if still unreachable */
  apply: (s: SiteTimes, p: number) => number | null
}

const ok = (v: number | null | undefined): v is number => typeof v === 'number' && v <= WINDOW_MIN
const best = (cur: number | null | undefined, alt: number | null) =>
  ok(cur) && (alt == null || cur <= alt) ? cur : alt != null && alt <= WINDOW_MIN ? alt : ok(cur) ? cur : null

export const INTERVENTIONS: Intervention[] = [
  {
    id: 'night-bus',
    name: 'Add late-night bus service',
    short: 'Night bus',
    time: '0030',
    param: {
      label: 'Night bus frequency',
      options: [{ value: 15, label: 'Every 15 min' }, { value: 30, label: 'Every 30 min' }, { value: 60, label: 'Hourly' }],
      default: 30,
    },
    assumptions: (h) => [
      'Night buses follow the same door-to-door path as the 11:00 trip.',
      `Riders wait half the headway on average (+${h / 2} min).`,
      'Trips that already work at 00:30 keep their time if it is faster.',
    ],
    apply: (s, h) => best(s.min_0030, ok(s.min_1100) ? s.min_1100 + h / 2 : null),
  },
  {
    id: 'extend-hours',
    name: 'Extend rail & metro operating hours',
    short: 'Longer hours',
    time: '0030',
    param: {
      label: 'Last service moves later by',
      options: [{ value: 60, label: '+1 hour' }, { value: 90, label: '+1.5 hours' }],
      default: 60,
    },
    assumptions: (x) => [
      `Services run ${x / 60} h later, so a 00:30 departure sees a first-train-like network.`,
      'Proxy: the 05:00 travel time (first services of the day) stands in for the extended night service.',
      x >= 90 ? 'A longer extension adds no extra speed in this simple proxy, only certainty.' : 'Trips that already work at 00:30 keep their time if it is faster.',
    ],
    apply: (s) => best(s.min_0030, ok(s.min_0500) ? s.min_0500 : null),
  },
  {
    id: 'early-frequency',
    name: 'Increase early-morning bus frequency',
    short: 'More 5am buses',
    time: '0500',
    param: {
      label: 'Close the gap to midday by',
      options: [{ value: 0.25, label: '25%' }, { value: 0.5, label: '50%' }, { value: 0.75, label: '75%' }],
      default: 0.5,
    },
    assumptions: (f) => [
      `More frequent 05:00 services remove ${Math.round(f * 100)}% of the extra time compared with 11:00.`,
      'Trips are never made faster than the 11:00 trip.',
    ],
    apply: (s, f) => {
      if (!ok(s.min_0500)) return ok(s.min_1100) ? s.min_1100 : null
      if (!ok(s.min_1100) || s.min_0500 <= s.min_1100) return s.min_0500
      return s.min_0500 - (s.min_0500 - s.min_1100) * f
    },
  },
  {
    id: 'connections',
    name: 'Improve transit connections',
    short: 'Better transfers',
    time: '0030',
    param: {
      label: 'Time saved per trip',
      options: [{ value: 5, label: '−5 min' }, { value: 10, label: '−10 min' }],
      default: 10,
    },
    assumptions: (m) => [
      `Better-timed transfers and shorter interchange walks save ${m} min per trip.`,
      'No new routes: trips with no transit at 00:30 stay unreachable.',
    ],
    apply: (s, m) => (ok(s.min_0030) ? Math.max(5, s.min_0030 - m) : null),
  },
]

export const interventionById = (id: string) => INTERVENTIONS.find((i) => i.id === id) ?? INTERVENTIONS[0]
