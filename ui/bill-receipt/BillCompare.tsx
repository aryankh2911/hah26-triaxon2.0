import type { BillRecord, ReceiptSubject } from './types'
import { InvisibleBillReceipt, rupees } from './InvisibleBillReceipt'

interface Side { bill: BillRecord; subject: ReceiptSubject }

/** Two receipts side by side, with a one-line verdict on the per-resident gap. */
export function BillCompare({ a, b }: { a: Side; b: Side }) {
  const [hi, lo] = (a.bill.per_resident_inr ?? 0) >= (b.bill.per_resident_inr ?? 0) ? [a, b] : [b, a]
  const ratio = lo.bill.per_resident_inr ? (hi.bill.per_resident_inr ?? 0) / lo.bill.per_resident_inr : null
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <InvisibleBillReceipt bill={a.bill} subject={a.subject} compact />
        <InvisibleBillReceipt bill={b.bill} subject={b.subject} compact />
      </div>
      <p className="rounded-[3px] border border-money/40 bg-money/10 px-3 py-2 text-[12px] leading-relaxed text-ink">
        Per resident, <b className="text-money">{hi.subject.area}</b> carries{' '}
        <b className="font-mono text-money">{ratio ? `${ratio.toFixed(1)}×` : 'more than'}</b> the hidden bill of{' '}
        <b className="text-money">{lo.subject.area}</b>{' '}
        <span className="font-mono text-ink-2">({rupees(hi.bill.per_resident_inr)} vs {rupees(lo.bill.per_resident_inr)} a year)</span>.
      </p>
    </div>
  )
}
