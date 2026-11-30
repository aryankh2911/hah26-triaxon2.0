// Copies the team's contract files into web/public/data so Vite can serve them.
// Read-only with respect to the sources: nothing in data/ or pipelines/ is modified.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, '..', '..')
const dest = resolve(here, '..', 'public', 'data')
mkdirSync(join(dest, 'digonce'), { recursive: true })

const files = [
  ['data/out/areas.geojson', 'areas.geojson'],
  ['data/out/hidden_cost_score.json', 'hidden_cost_score.json'],
  ['data/out/layer_fiscal.json', 'layer_fiscal.json'],
  ['data/out/layer_digonce.json', 'layer_digonce.json'],
  ['data/out/layer_transit.json', 'layer_transit.json'],
  ['data/ref/demo_wards.geojson', 'demo_wards.geojson'],
  ['pipelines/transit/job_sites.csv', 'job_sites.csv'],
  ['data/out/invisible_bill.json', 'invisible_bill.json'],
  // dig-once detail files (Ayush): permits, clash clusters, road segments, context, summary
  ['data/out/digonce/permits.geojson', 'digonce/permits.geojson'],
  ['data/out/digonce/clusters.json', 'digonce/clusters.json'],
  ['data/out/digonce/roads.geojson', 'digonce/roads.geojson'],
  ['data/out/digonce/context.geojson', 'digonce/context.geojson'],
  ['data/out/digonce/summary.json', 'digonce/summary.json'],
  ['data/out/digonce/tender_roads.geojson', 'digonce/tender_roads.geojson'],
  ['data/out/digonce/signals.json', 'digonce/signals.json'],
  ['data/out/digonce/records.json', 'digonce/records.json'],
  ['data/out/transit_network.geojson', 'transit_network.geojson'],
  ['data/out/typologies.json', 'typologies.json'],
  ['data/out/ward_briefings.json', 'ward_briefings.json'],
]

let missing = 0
for (const [src, name] of files) {
  const from = join(repo, src)
  if (!existsSync(from)) {
    console.warn(`[sync-data] missing ${src} (the app will show it as unavailable)`)
    missing++
    continue
  }
  copyFileSync(from, join(dest, name))
}
console.log(`[sync-data] copied ${files.length - missing}/${files.length} files to web/public/data`)
