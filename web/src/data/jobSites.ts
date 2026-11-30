import type { JobSite } from '../types'

/** Parses pipelines/transit/job_sites.csv (simple CSV, no quoted commas in the used columns). */
export function parseJobSites(csv: string): JobSite[] {
  const lines = csv.trim().split(/\r?\n/)
  const header = lines[0].split(',')
  const col = (n: string) => header.indexOf(n)
  const iName = col('name'), iCat = col('category'), iLat = col('lat'), iLon = col('lon'), iSrc = col('coord_source')
  if (iName < 0 || iLat < 0 || iLon < 0) throw new Error('job_sites.csv: missing columns')
  return lines.slice(1).filter(Boolean).map((line) => {
    const c = line.split(',')
    return {
      name: c[iName],
      category: iCat >= 0 ? c[iCat] : '',
      lat: Number(c[iLat]),
      lon: Number(c[iLon]),
      coordSource: iSrc >= 0 ? c[iSrc] : '',
    }
  }).filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon))
}
