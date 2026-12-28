# Version 24 — conservative review notification cleanup

The verified accounting report and the older internal warehouse ledger are independent sources.
The notification badge excludes a legacy group only when all of its reasons are fee/weight,
every lot is an imported stock-only unpriced record, the same season, unique owner,
contract and full set of product codes match the current full product-code report, prior
movement records remain present, and the newer report has valid weights, fees, receipts
and no code-level review. Manual financial activity, genuine mismatches, missing records,
and prior import failures remain visible for review. Old alerts are available in a read-only
archive via the review screen. No storage migration, payment, deletion or settlement is
performed; urgent debt/service alerts and financial calculations are unchanged. Eligibility
is recalculated from the current report and ledger on each view, including offline.

Tests use synthetic data only, cover mismatch, incomplete source, newer old report, changed
movement, duplicate owner, manual payment, and archive switching without modifying state.
Release requires browser QA and user approval. The exact reduction of notifications on the
live profile must be checked after release; do not assume all previous warnings qualify.
