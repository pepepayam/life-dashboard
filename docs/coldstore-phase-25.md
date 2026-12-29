# Version 25 — separate older ledger notices with a newer report reference

Version 24 conservatively required an unpriced stock-only lot and exact product
labels before excluding repeated fee/weight warnings. Production verification
showed the prior ledger may contain rated imported lots and older summary labels.
All 129 contract identities and 141 product-code/customer identities were present
in the current accounting report, but the legacy quantities and rates are not
necessarily identical. Do not label those records reconciled or settled.

The review inbox now provides a fourth view, "old ledger with report reference".
A historical imported group with only fee/weight warnings and a fully matched,
complete, dated product-code report can be viewed there instead of the operational
badge, even when legacy rate or product-label fields differ. It is not archivable
as resolved; its old statement and current report remain accessible. Records
without an unambiguous identity, newer data, missing/mismatched historic movements,
unallocated or independent financial activity, unknown balances, other unresolved
reasons, or previous import failure remain in the open list.

No migration, payment, inventory modification or ledger write. The operational
collection alerts still use the accounting report by product code. Each condition
is reevaluated on view; a loss of coverage immediately reopens an item. Production
counts must be checked after release rather than assumed from synthetic tests.
