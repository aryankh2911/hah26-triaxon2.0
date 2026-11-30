import { useEffect, useState } from 'react'

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

/** Rolls each digit of `text` into place, like a mechanical counter. Non-digits render as-is. */
export function Odometer({ text, delayMs = 0 }: { text: string; delayMs?: number }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    setArmed(false)
    const t = setTimeout(() => setArmed(true), delayMs + 30)
    return () => clearTimeout(t)
  }, [text, delayMs])

  let digitIndex = 0
  return (
    <span className="ib-odo" aria-label={text}>
      {[...text].map((ch, i) => {
        if (!/\d/.test(ch)) return <span key={i} aria-hidden="true">{ch}</span>
        const d = Number(ch)
        const stagger = digitIndex++ * 22
        return (
          <span key={i} className="ib-odo-digit" aria-hidden="true">
            <span
              className="ib-odo-strip"
              style={{
                transform: `translateY(-${armed ? d * 1.15 : 0}em)`,
                transitionDelay: `${stagger}ms`,
              }}
            >
              {DIGITS.map((n) => <i key={n}>{n}</i>)}
            </span>
          </span>
        )
      })}
    </span>
  )
}
