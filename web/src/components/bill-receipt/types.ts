// Mirrors data/out/invisible_bill.json (written by pipelines/fiscal/bill.py).

export interface BillItem {
  key: 'fiscal' | 'dig' | 'transit' | string
  label: string
  inr_per_year: number | null
  basis: string
  simulated: boolean
}

export interface BillRecord {
  total_inr_per_year: number | null
  per_resident_inr: number | null
  items: BillItem[]
  /** null when the transit layer has no entry for this hexagon yet */
  per_night_worker_inr_per_year: number | null
  complete: boolean
  simulated_items: string[]
}

export type BillFile = Record<string, BillRecord>

/** What the receipt needs to print one hexagon's bill. */
export interface ReceiptSubject {
  h3_id: string
  /** e.g. "Andheri East" */
  area: string
  /** e.g. "K/E" */
  ward: string
  population?: number | null
  /** top reasons to print under the total (optional) */
  reasons?: string[]
}
