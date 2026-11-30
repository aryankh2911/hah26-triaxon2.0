import { useEffect, useRef, useState } from 'react'
import type { BillRecord, ReceiptSubject } from './types'
import { Odometer } from './Odometer'
import './receipt.css'

const SECONDS_PER_YEAR = 365 * 24 * 3600

/** ₹ crore with two decimals, e.g. "₹27.73 cr". */
export const crore = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n)
    ? '—'
    : `₹${(n / 1e7).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} cr`
export const rupees = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n) ? '—' : `₹${Math.round(n).toLocaleString('en-IN')}`

const ITEM_ACCENT: Record<string, string> = { fiscal: 'var(--color-money)', dig: 'var(--color-dig)', transit: 'var(--color-transit)' }

interface Props {
  bill: BillRecord
  subject: ReceiptSubject
  /** Re-print (animate) whenever this changes; defaults to the hexagon id. */
  printKey?: string
  compact?: boolean
}

/**
 * The Invisible Bill for one hexagon, printed as a receipt: it slides out of a slot,
 * line items appear in turn, ₹ figures roll like an odometer, and a counter shows
 * what the area has lost since the bill printed.
 */
export function InvisibleBillReceipt({ bill, subject, printKey, compact = false }: Props) {
  const key = printKey ?? subject.h3_id
  const [printed, setPrinted] = useState(false)
  useEffect(() => {
    setPrinted(false)
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setPrinted(true)))
    return () => cancelAnimationFrame(r)
  }, [key])

  return (
    <div className="ib-printer">
      <div className="ib-slot" />
      <div className="ib-feed">
        <article className={`ib-paper ${printed ? 'is-printed' : ''} ${compact ? 'is-compact' : ''}`} aria-label={`Invisible bill for ${subject.area}`}>
          <header className="text-center">
            <h3 className="ib-title">THE INVISIBLE BILL</h3>
            <p className="ib-meta">
              {subject.area} · {subject.ward}
              {subject.population != null && <><br />{subject.population.toLocaleString('en-IN')} residents · billing period 1 year</>}
            </p>
          </header>

          {bill.items.map((it, i) => (
            <div key={it.key} className="ib-row" style={{ transitionDelay: `${700 + i * 160}ms` }}>
              <span className="ib-label">
                <span className="ib-dot" style={{ background: ITEM_ACCENT[it.key] ?? 'currentColor' }} />
                {it.label.replace(/^\S+\s/, '')}
                {it.simulated && <span className="ib-stamp">SAMPLE</span>}
              </span>
              <span className="ib-amt">{printed ? <Odometer text={crore(it.inr_per_year)} delayMs={700 + i * 160} /> : crore(it.inr_per_year)}</span>
              {!compact && <span className="ib-basis">{it.basis}</span>}
            </div>
          ))}

          <div className="ib-total">
            <span>TOTAL DUE</span>
            <span className="ib-amt">{printed ? <Odometer text={crore(bill.total_inr_per_year)} delayMs={1300} /> : crore(bill.total_inr_per_year)}</span>
          </div>
          <div className="ib-sub"><span>per resident</span><b>{rupees(bill.per_resident_inr)}/yr</b></div>
          <div className="ib-sub"><span>per night-shift worker (commute)</span><b>{rupees(bill.per_night_worker_inr_per_year)}/yr</b></div>

          {!compact && subject.reasons && subject.reasons.length > 0 && (
            <ul className="ib-why">{subject.reasons.slice(0, 3).map((r, i) => <li key={i}>{r}</li>)}</ul>
          )}

          <LostCounter perYear={bill.total_inr_per_year} resetKey={key} />
          <div className="ib-barcode" aria-hidden="true" />
          <div className="ib-cell">CELL {subject.h3_id.toUpperCase()}</div>
        </article>
      </div>
    </div>
  )
}

function LostCounter({ perYear, resetKey }: { perYear: number | null; resetKey: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!perYear) return
    const perSec = perYear / SECONDS_PER_YEAR
    const t0 = performance.now()
    const id = setInterval(() => {
      if (ref.current) ref.current.textContent = rupees((perSec * (performance.now() - t0)) / 1000)
    }, 200)
    return () => clearInterval(id)
  }, [perYear, resetKey])
  return (
    <div className="ib-lost">
      <div className="ib-lost-k">Lost since this bill printed</div>
      <div className="ib-lost-v" ref={ref}>₹0</div>
    </div>
  )
}
