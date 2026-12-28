# Phase 16 — Contract-level statements
- Key: customer identity + solar season + explicit contract number (legacy records without a contract number remain marked for review).
- New offline contract list, Persian search, detail/print, initial and exited kilograms, remaining inventory, review and debt status.
- Zero/unset legacy rate is unknown, not free. Only confirmed full fee or valid financial rate appears as a known fee.
- Verified paired warehouse reports may produce a suggested full period fee using explicit grade, configured annual tariff and original incoming weight. Generic apple does not imply a grade. The estimate is not a financial document; the operator must confirm it. An estimate-confirmed fee expires after Esfand for stock held into Farvardin; daily rates require review.
- Receipts are actual recorded rent income and cleared incoming cheques only. Unassigned receipts remain separate, deduplicated in totals and may be assigned to an exact contract without changing monetary amounts, accounts or transaction dates.
- Customer/contract reports exclude unknown balances from known totals and count pending reviews. P&L and legacy financial records remain unchanged. No real warehouse or receipt data was imported; no real tariff is embedded in source.
- Synthetic tests cover missing rates, contract grouping, grade selection, original weight, seasonal expiry, receipt assignment and accounting preservation. Browser smoke checks Persian search and contract detail offline.
- Deployment: development only; main and life-data untouched. Review paired operational files and actual receipt list before trusting live totals.
