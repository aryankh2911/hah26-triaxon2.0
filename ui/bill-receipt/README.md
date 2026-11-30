# Invisible Bill receipt (owner: Aryan)

A React + TypeScript component that prints a hexagon's **Invisible Bill** as a receipt. It slides out of a slot,
line items appear in turn, ₹ figures roll like an odometer, and a live counter shows what the area has lost since
the bill printed. It also has `BillCompare` for two bills side by side.

It's styled with the web app's own theme tokens (`--color-money`, `--color-dig`, `--color-transit`, `--font-mono`, …
from `web/src/index.css`), so it matches the rest of the UI with no extra setup.

Data: `data/out/invisible_bill.json`, written by `pipelines/fiscal/bill.py`.

## Adding it to the web app (for Vedansh; about 4 small edits, all in `web/`)
Tested against `feat/web` in a scratch copy: `tsc -b` and `vite build` both pass.

1. **Copy the component in.** It has to live under `web/src` so it resolves the app's React:
   ```bash
   cp -r ui/bill-receipt web/src/components/bill-receipt
   ```
2. **Sync the data.** In `web/scripts/sync-data.mjs`, add `['data/out/invisible_bill.json', 'invisible_bill.json'],` to the file list.
3. **Load it.** In `web/src/types.ts`, add `bill: BillFile | null` to `AppData`. In `loadData.ts`, before the `return`:
   ```ts
   const bill = await fetchFile('invisible_bill.json').then((t) => JSON.parse(t)).catch(() => null)
   return { /* …existing… */, bill, /* … */ }
   ```
4. **Show it** in `Inspector.tsx`, for example after the Hidden Cost Score block:
   ```tsx
   import { InvisibleBillReceipt } from './bill-receipt'
   …
   {data.bill?.[selected] && (
     <Block title="The Invisible Bill" right={<span className="text-[10px] text-ink-3">₹ per year</span>}>
       <InvisibleBillReceipt
         bill={data.bill[selected]}
         subject={{ h3_id: selected, area: areaName(info.wardLabel), ward: info.ward,
                    population: info.population, reasons: combined?.reasons.filter((r) => !r.includes('STUB')) }}
       />
     </Block>
   )}
   ```

## API
```tsx
<InvisibleBillReceipt bill={BillRecord} subject={{ h3_id, area, ward, population?, reasons? }} compact? printKey? />
<BillCompare a={{ bill, subject }} b={{ bill, subject }} />
```
- The receipt re-prints whenever `printKey` (default: `h3_id`) changes.
- Line items with `simulated: true` get a red **SAMPLE** stamp (dig-once until the real layer lands).
- Motion is turned off under `prefers-reduced-motion`.

## Standalone preview
A self-contained prototype with the same look is published as a private claude.ai page (ask Aryan for the link).
