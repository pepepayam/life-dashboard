# Phase 15 — Coldstore review notification

The global top bar shows a bell and the number of open items. On desktop it includes a short Persian label; on phones the icon has a numeric badge and remains accessible at all times. Clicking it opens the searchable “نیازمند رسیدگی” page, independent of the collection alert. Count is per contract, or per ungroupable record / last failed import, not per reason.

The read-only queue is derived from saved records: unknown original/current weight, missing customer or product, invalid dates or billing basis, ambiguous legacy grouping, unverified full storage fee, unallocated storage receipts, and physical/financial discrepancies. A successfully confirmed pair of reports also marks previously active same-season records absent from the verified source; stock is retained, never implicitly closed. A later verified reappearance clears that metadata. The last failed import stores only a bounded error message and date in the encrypted settings (no raw files or financial/stock writes); a successful verified import clears it.

The page links to lot details, customer statements, fee verification, transaction review and corrected report import. A physical/financial discrepancy can be explicitly acknowledged after review; confirmation changes only review metadata, not amounts or stock. If source movements, weights or dates change later, the fingerprint changes and the item reappears. Other reasons remain open until actually corrected. Fee verification does not mark a debt paid; the >50% collection alert remains governed by the full payment rule.

The bell updates on database changes, route refresh and sync/restore refresh; notifications are internal and work offline, with no push permission or data sent to external services. No live user data is included in tests or repository.

Regression and UI tests cover grouping, no mutation on viewing, acknowledgment safeguards/reopening, missing-row handling, ungroupable contracts, receipt allocation, failed imports and search. Browser smoke covers mobile/desktop offline notification and resolution.
