import { useEffect, useRef } from 'react'

/** Monsoon over the map: rain streaks plus a deep-water vignette once the season passes 31 May. */
export function MonsoonOverlay({ on }: { on: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const level = useRef(on ? 1 : 0)
  level.current = on ? 1 : 0
  useEffect(() => {
    const cv = ref.current!
    const ctx = cv.getContext('2d')!
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const drops = Array.from({ length: 1100 }, () => ({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.8, l: 9 + Math.random() * 16 }))
    let shown = level.current, raf = 0
    const draw = () => {
      const dpr = devicePixelRatio
      const W = (cv.width = cv.clientWidth * dpr), H = (cv.height = cv.clientHeight * dpr)
      shown += (level.current - shown) * 0.05
      ctx.clearRect(0, 0, W, H)
      if (shown > 0.01) {
        ctx.strokeStyle = `rgba(170, 205, 228, ${0.32 * shown})`
        ctx.lineWidth = dpr
        ctx.beginPath()
        const n = Math.floor(drops.length * shown)
        for (let i = 0; i < n; i++) {
          const d = drops[i]
          if (!reduce) { d.y += d.v * 0.012; d.x += 0.0016; if (d.y > 1) { d.y = -0.05; d.x = Math.random() } }
          const x = d.x * W, y = d.y * H
          ctx.moveTo(x, y); ctx.lineTo(x + d.l * 0.25 * dpr, y + d.l * dpr)
        }
        ctx.stroke()
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[5] transition-opacity duration-1000"
        style={{ opacity: on ? 1 : 0, background: 'radial-gradient(ellipse at 50% 42%, transparent 35%, rgba(22, 74, 104, 0.5))' }}
      />
      <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[6] h-full w-full" />
    </>
  )
}
