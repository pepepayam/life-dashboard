# Phase 12 — Coldstore collection reminder

## Confirmed business rule

For each contract, the denominator is its original intake weight in kilograms. Cumulative release **strictly greater than 50%** triggers the in-app reminder. Exactly 50% is exempt. The reminder remains until the full contract storage fee is paid, including any accrued daily fees under the existing tariff. No fee, cash-flow total, or stock movement is created by viewing the reminder.

## Implementation

- The dashboard (all units or coldstore filter) and coldstore page show customer, contract, Jalali harvest season, original/released/remaining weight, percent and collection status. The screen is responsive and works offline.
- The explicit contract number, customer ID and arrival harvest season identify a contract, across partitions. New unnumbered contracts have stable lineage; split fragments retain it. Old unnumbered fragments with an identical signature are flagged for reconciliation rather than silently treated as one verified contract. Enter explicit contract numbers consistently to avoid ambiguity.
- Summary imports use recorded original weight and current remainder. Fully released positive-intake report rows are now retained as closed stock-only records; repeated reports do not duplicate them. Previously omitted rows require reimport of a suitable report. Missing rows do not imply exits. Invalid/missing weights require review, not a fabricated percentage.
- Only incoming payments classified as storage rent and explicitly allocated to the same contract count. Cleared incoming cheques can also be allocated; pending or bounced cheques, unrelated categories or customers and future receipts do not settle alerts. Previously recorded receipts can be assigned by editing their transaction or cheque; do not register them twice.
- Stock-only reports and ambiguous legacy splits have no trustworthy calculated fee. The user can enter a verified full fee for the reminder only; this does not create revenue or alter accounting totals. A changed stock snapshot invalidates that verification, and it can be revised in the settled-contract list if the actual fee changes. Existing records are not automatically migrated.
- Cash collection reminders are distinct from accounting accrual; fee algorithms and financial reports are unchanged. No external notifications or background access to private records.

## Testing

All tests use synthetic local data; no connection to life-data or private credentials. Tests cover exact half, cumulative partial exits including fractional weight, partition grouping, seasonal isolation, full versus partial receipt, cheque clearance/reversal, unrelated/future receipts, imported history, verified full amount and read-only calculation. Browser smoke includes mobile/offline payment form and alert closure. Deployment only after user approval.
