import { Box, Clock, Film, Layers, Play, Square } from 'lucide-react'
import type { DataStatus, LayerId, TimeKey } from '../types'
import { TIME_LABEL } from '../types'
import { layerDef } from '../layers/layers'

interface Props {
  wards: string[]
  layer: LayerId
  time: TimeKey
  status: DataStatus[]
  basemapOnline: boolean | null
  demoRunning: boolean
  onStartDemo: () => void
  onExitDemo: () => void
  onReplayIntro: () => void
  /** the three-layer 3D story (dig once), optional */
  onStory?: () => void
}

export function TopBar({ wards, layer, time, status, basemapOnline, demoRunning, onStartDemo, onExitDemo, onReplayIntro, onStory }: Props) {
  const def = layerDef(layer)
  const required = status.filter((s) => !s.optional)
  const loaded = required.filter((s) => s.ok).length
  const stubs = status.filter((s) => s.ok && s.stub).length
  const healthy = loaded === required.length
  return (
    <header className="h-12 shrink-0 flex items-center border-b border-line bg-panel/95 px-4 gap-5 relative z-20">
      <div className="flex items-center gap-3 min-w-0">
        <Logo />
        <div className="leading-none">
          <div className="text-[13px] font-semibold tracking-[0.16em] text-ink">THE INVISIBLE BILL</div>
          <div className="text-[9.5px] tracking-[0.22em] text-ink-3 mt-1">MUMBAI URBAN INTELLIGENCE</div>
        </div>
      </div>

      <Divider />
      <Field label="Wards">
        <span className="font-mono text-[11px] text-ink-2" title={wards.join(', ')}>{wards.length <= 4 ? wards.join(' · ') : `${wards.length} BMC wards`}</span>
      </Field>
      <Field label="Layer">
        <span className="flex items-center gap-1.5 text-[12px] text-ink">
          <Layers size={12} style={{ color: def.accent }} />
          {def.name}
        </span>
      </Field>
      <Field label="Time context">
        <span className="flex items-center gap-1.5 text-[12px] text-ink">
          <Clock size={12} className="text-ink-3" />
          {layer === 'transit' ? <span className="font-mono">{TIME_LABEL[time]} departure</span> : <span className="text-ink-2">All day · annual</span>}
        </span>
      </Field>

      <div className="flex-1" />

      <Field label="System" align="right">
        <span className="flex items-center gap-1.5 text-[11px] text-ink-2">
          <span className={`h-1.5 w-1.5 rounded-full ${healthy ? 'bg-good' : 'bg-warn'}`} />
          <span className="num">{loaded}/{required.length} feeds</span>
          {stubs > 0 && <span className="text-warn">· {stubs} placeholder</span>}
          {basemapOnline === false && <span className="text-ink-3">· offline basemap</span>}
        </span>
      </Field>
      <Divider />

      <button
        onClick={onReplayIntro}
        title="Replay the introduction"
        className="flex items-center gap-1.5 rounded-sm border border-line px-2.5 py-1.5 text-[10.5px] font-semibold tracking-[0.12em] text-ink-2 hover:text-ink hover:border-ink-3 transition-colors"
      >
        <Film size={11} /> INTRO
      </button>
      {onStory && !demoRunning && (
        <button
          onClick={onStory}
          title="The bill in 3D: money, digging and the night commute"
          className="flex items-center gap-1.5 rounded-sm border border-line px-2.5 py-1.5 text-[10.5px] font-semibold tracking-[0.12em] text-ink-2 hover:text-ink hover:border-ink-3 transition-colors"
        >
          <Box size={11} /> 3D STORY
        </button>
      )}
      {demoRunning ? (
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-sm border border-transit/50 bg-transit/10 px-2 py-1 text-[10px] font-semibold tracking-[0.14em] text-transit">
            <span className="h-1.5 w-1.5 rounded-full bg-transit live-dot" />
            DEMO IN PROGRESS
          </span>
          <button
            data-demo-control
            onClick={onExitDemo}
            className="flex items-center gap-1.5 rounded-sm border border-line bg-panel-2 px-3 py-1.5 text-[11px] font-semibold tracking-[0.12em] text-ink hover:border-ink-3 transition-colors"
          >
            <Square size={10} fill="currentColor" /> EXIT DEMO
            <kbd className="ml-1 font-mono text-[9px] text-ink-3">ESC</kbd>
          </button>
        </div>
      ) : (
        <button
          onClick={onStartDemo}
          disabled={!healthy && loaded < 2}
          className="group flex items-center gap-2 rounded-sm bg-accent px-3.5 py-1.5 text-[11px] font-bold tracking-[0.16em] text-bg shadow-[0_0_0_1px_rgba(54,197,240,0.4),0_0_18px_rgba(54,197,240,0.25)] hover:brightness-110 active:brightness-95 disabled:opacity-40 transition"
        >
          <Play size={11} fill="currentColor" /> LIVE DEMO
        </button>
      )}
    </header>
  )
}

function Field({ label, children, align }: { label: string; children: React.ReactNode; align?: 'right' }) {
  return (
    <div className={`flex flex-col gap-1 ${align === 'right' ? 'items-end' : ''}`}>
      <span className="eyebrow !text-[9px]">{label}</span>
      {children}
    </div>
  )
}

const Divider = () => <div className="h-6 w-px bg-line" />

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <path d="M16 3.5l10.8 6.25v12.5L16 28.5 5.2 22.25V9.75z" fill="none" stroke="#36C5F0" strokeWidth="1.8" />
      <path d="M16 10.5l4.8 2.8v5.4L16 21.5l-4.8-2.8v-5.4z" fill="#EF5350" />
    </svg>
  )
}
