# Phase 13 — Warehouse report import

The coldstore import accepts Excel 2003 SpreadsheetML (.xls/.xml) summary reports, quantity-cardex reports, and warehouse-document lists. Select the full-season quantity cardex and document list together for cross-validation; one file is also supported. This does not support arbitrary binary XLS, XLSX or PDF.

The cardex running balances are checked per contract (not per partition), and both report totals are checked. When both exports are selected, their dates and all document identities, dates, customers, products, weights and carton counts must agree. The importer aggregates entry/exit documents into contract/partition inventory, preserves source product, original intake, actual first entry and final exit date, and displays a read-only movement history. The harvest season is inferred from the report date, allowing pre-Mehr arrivals in that harvest season to remain grouped together.

Importing a repeated identical report is a no-op. Prior documents cannot silently disappear or change; stale reports, ambiguous identities, negative balances, inconsistent reports and manual contract overlap are refused before any write. Missing rows are not evidence of exit. Statistical lots remain separate from the financial ledger; actual rates and payments are not inferred from operational data. Contract PDFs and receipts are not imported by this feature. No personal data, actual files, or user tariffs belong in the source repository or synthetic tests.

Tests include source reconciliation, partition rollup, actual dates, repeat imports, invalid totals/documents and offline two-file browser import with a 60% release alert.
