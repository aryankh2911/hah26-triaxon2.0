import type { DemoCaption, Overlay } from '../demo/useLiveDemo'
import { Logo } from './TopBar'

export function DemoCaptionBar({ caption }: { caption: DemoCaption | null }) {
  if (!caption) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 z-30 flex justify-center px-6">
      <div key={caption.step} data-demo-control className="anim-fade-up w-[560px] max-w-full overflow-hidden rounded-[3px] border border-line bg-panel/95 backdrop-blur shadow-[0_12px_40px_rgba(0,0,0,0.5)]">
        <div className="flex items-start gap-3 px-4 py-3">
          <span className="mt-0.5 font-mono text-[10px] text-ink-3 num">{String(caption.step).padStart(2, '0')}/{String(caption.total).padStart(2, '0')}</span>
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-ink">{caption.title}</div>
            {caption.body && <div className="mt-0.5 text-[12px] leading-snug text-ink-2">{caption.body}</div>}
          </div>
        </div>
        <div className="h-[2px] bg-line">
          <div className="h-full bg-accent" style={{ transformOrigin: 'left', animation: `progress ${caption.ms}ms linear both` }} />
        </div>
      </div>
    </div>
  )
}

export function DemoOverlay({ overlay, wards }: { overlay: Overlay; wards: string[] }) {
  if (!overlay) return null
  if (overlay === 'title') {
    return (
      <div className="anim-fade-in absolute inset-0 z-40 flex items-center justify-center bg-bg/92 backdrop-blur-sm">
        <div className="text-center px-8">
          <div className="flex justify-center"><Logo size={44} /></div>
          <h1 className="mt-5 text-[40px] font-semibold tracking-[0.18em] text-ink">THE INVISIBLE BILL</h1>
          <p className="mx-auto mt-4 max-w-[560px] text-[17px] leading-relaxed text-ink-2">
            “Cities don't fail because of what they spend.<br />They fail because of costs nobody sees.”
          </p>
          <div className="mt-6 eyebrow">Mumbai · {wards.join(' · ')}</div>
        </div>
      </div>
    )
  }
  return (
    <div className="anim-fade-in absolute inset-0 z-40 flex items-center justify-center bg-bg/80 backdrop-blur-[2px]">
      <div className="text-center px-8">
        <h1 className="text-[clamp(24px,2.6vw,40px)] font-semibold leading-tight tracking-[0.08em] text-ink">
          MUMBAI CAN'T FIX WHAT IT CAN'T SEE.
        </h1>
        <h1 className="mt-2 text-[clamp(24px,2.6vw,40px)] font-semibold tracking-[0.08em] text-accent">NOW IT CAN.</h1>
        <div className="mt-6 eyebrow">The Invisible Bill · Hack After Hours × Triaxon 2.0</div>
      </div>
    </div>
  )
}
