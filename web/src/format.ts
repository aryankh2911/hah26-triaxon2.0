export function inr(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  const a = Math.abs(n)
  if (a >= 1e7) return `₹${(n / 1e7).toFixed(a >= 1e8 ? 0 : 1)} cr`
  if (a >= 1e5) return `₹${(n / 1e5).toFixed(a >= 1e6 ? 0 : 1)}L`
  return `₹${Math.round(n).toLocaleString('en-IN')}`
}

export const pct = (n: number, d = 0) => `${n.toFixed(d)}%`
/** like pct, but a small non-zero share reads "<1%" instead of rounding to "0%" */
export const pctShare = (n: number) => (n > 0 && n < 1 ? '<1%' : `${n.toFixed(0)}%`)
export const mins = (n: number | null | undefined) => (n == null ? '—' : `${Math.round(n)} min`)
export const shortH3 = (h: string) => h.replace(/f+$/, '').slice(-5)
export const siteShort = (n: string) => n.replace(/\s*\(.*\)$/, '')

/** "K-East (Andheri E)" → "Andheri East"; "H-East (Bandra E / Santacruz E)" → "Bandra East / Santacruz East" */
export function areaName(wardLabel: string): string {
  const m = wardLabel.match(/\((.*)\)/)
  const inner = m ? m[1] : wardLabel
  return inner.replace(/\bE\b/g, 'East').replace(/\bW\b/g, 'West')
}
