# Version 24 — conservative review notification cleanup

The verified accounting report and the older internal warehouse ledger are independent sources.
The notification badge excludes a legacy group only when all of its reasons are fee/weight,
every lot is an imported stock-only unpriced record, the same season, unique owner,
contract and full set of product codes match the current full product-code report, prior
movement records remain present, and the newer report has valid weights, fees, receipts
and no code-level review. Manual financial activity, genuine mismatches, missing records,
and prior import failures remain visible for review. Old alerts are available in the matched and archive review views, with review-only metadata actions. No storage migration, payment, deletion or settlement is
performed; urgent debt/service alerts and financial calculations are unchanged. Eligibility
is recalculated from the current report and ledger on each view, including offline.

Tests use synthetic data only, cover mismatch, incomplete source, newer old report, changed
movement, duplicate owner, manual payment, and archive switching without modifying state.
Release requires browser QA and user approval. The exact reduction of notifications on the
live profile must be checked after release; do not assume all previous warnings qualify.

## Review inbox
The review page separates open, automatically matched, and manually archived items.
Open items may be marked seen, which does not close them or change their badge count.
An eligible matched item can be archived individually or in one batch, and restored
to the matched list. The batch is validated completely before writing any marks.
Each mark lives in a separate encrypted settings record (cs21:reviewMark), using
the existing sync and backup mechanism. Fingerprints bind marks to the report, lot,
and reason evidence. A new report resets changed marks; a failed coverage check
always shows the warning in the open list even if it was previously archived.
Existing explicit warehouse-discrepancy review actions are retained separately.
Neither urgent collection nor code-level unresolved warnings has an archive action.
