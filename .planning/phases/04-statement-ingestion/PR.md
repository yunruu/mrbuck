# feat(ingestion): review and reconcile Singapore statements locally

## Summary

Implements IMP-01 through IMP-04 on `yunru/statement-ingestion` from a008bc0, following the verified Phase 3 merge in PR #3.

- Decode UTF-8 CSV, XLSX and text PDFs including protected files in a cancellable local worker. Pin Papa Parse and publisher-hosted SheetJS CE with integrity. Reuse PDF.js. Keep passwords, raw files and unapproved drafts out of the journal.
- Detect versioned DBS/POSB, OCBC and UOB deposit and card layouts. Support headerless mapping, explicit directions and ambiguous dates, currency and settlement review.
- Show source, coverage, category reasons, exceptions, full-file controls and proposed counts in the local harness. Allow corrections, splits, aliases, one-off decisions, exclusions and cancellation before one monthly approval.
- Reconcile repeats, overlaps, manual postings, transfers and card payments with inspectable evidence. Preserve identical purchases, original FX and approved source receipts. Support detach and unlink. Replay classifications before approval and learn only from confirmed evidence.
- Preserve the encrypted storage API, independent financial domain, existing property tests and isolated Phase 1 lab. Update scope, architecture, setup, review, verification and handover records.

## Verification

- [x] `npm run check` including ES-only compilation
- [x] `npm test` 69/69, including the 10,000-case property run and recovery regressions
- [x] `npm run test:browser` 4/4 in headless Chrome including canary and reload checks
- [x] `npm run test:phase1` 15/15
- [x] `npm audit` zero reported vulnerabilities, direct archive integrity checked separately
- [x] Compiled harness smoke test and independent review fixes

[Evidence](04-VERIFICATION.md) covers 16 synthetic layout-period cases and all four formats across the suite. The $1,000 transfer and $500 repayment leave $80 spending and $0 income. Repeat adds zero entries. Cancelled, stale, interrupted and quota-denied batches leave no partial writes.

## Review locally

Follow the [synthetic walkthrough](../../../README.md#statement-review). Review [the findings](04-REVIEW.md) and [contract](../../ARCHITECTURE.md#phase-4-statement-ingestion-contract). Do not use real statements.

## Risks and rollback

Bank format drift and mobile performance remain unverified. The worker and PDF assets are large. The single-writer journal grows with history and the existing 64 MiB backup ceiling applies. Disable import controls first on rollback. Preserve the reader for new commands and a verified encrypted backup. Never downgrade an active journal to an incompatible writer.

Phase 1 UAT 4–7 remain explicitly postponed and optional Phase 2 physical Touch ID is still open. No deployment or later phase is included.
