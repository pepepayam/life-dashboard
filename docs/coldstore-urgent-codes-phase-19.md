# Version 19 — coldstore urgent contract visibility
- Show the contract code in red wherever the dashboard collection alerts or accounting/contract statement tables show an existing collection alert.
- Keep accounting snapshots and internal ledgers separated. No code-only cross-matching, no changes to contracts, receipts, fee calculations, or sync data.
- Existing strict threshold: more than half the initial weight released; positive or unknown balance. Exact half and fully settled contracts are not highlighted. Unknown amounts require reconciliation before demanding payment.
- Persian digits retained, accessible status label and high-contrast colors for light/dark themes; existing mobile layout retained.
- Accounting snapshot reflects imported receipt report dates; import updated reports to refresh status.
- Synthetic UI coverage checks urgent, half, settled, unresolved and search results; browser smoke checks red rendering.
- Increment PWA version/cache to 19; publication only after owner approval.

## Browser tab release number
- Version 19 appears first in the title of every browser tab (including locked/login pages); the route title follows the app name.
- The title comes from the actual loaded release, not a waiting service worker. The static HTML title is verified against the JavaScript release constant.
- Synthetic upgrade tests verify stale tabs stay on 19, the explicitly upgraded tab shows 20 and offline restart reports the cached release.

## Accounting report as primary operational view
- If an imported reconciled snapshot exists, default to accounting on entry to coldstore; existing explicitly selected ledger tabs remain available.
- Do not display old internal-ledger totals alongside accounting as if they were accounting totals. Dashboard legacy alerts are in a collapsed, explicitly labeled section.
- Show report dates, stock weight, receipt count, contract-level weight and balances; urgent records first and filter all/urgent/settled/reconciliation.
- No real financial data is packaged with the app, and no records are deleted or booked to bank accounts. Import and encrypted synchronization remain explicit.
