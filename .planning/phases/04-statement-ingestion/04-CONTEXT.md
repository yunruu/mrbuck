# Phase 4 · Statement ingestion

Explicit approval on 22 December 2026, after verifying that PR #3 at a008bc0 contains 4e051e9. [Scope](../../REQUIREMENTS.md) and [exit criteria](../../ROADMAP.md#phase-4-statement-ingestion) implement [journey 2](../../PRD.md#2-review-the-month).

| Scope | Required evidence |
| --- | --- |
| IMP-01 · Gate 1 | Offline CSV, XLSX, text and protected text PDF, recoverable password failure, scan and malformed input guidance |
| IMP-02 · Gates 1–2 | Independent DBS/POSB, OCBC and UOB adapters for deposits and cards, at least two periods each. Generic mapping and explicit date, direction and currency uncertainty |
| IMP-03 · Gate 2 | Account selection, coverage, source, proposed category and reason, filter, controls, corrections, alias, split, exception, exclusion and counts. No partial approval or learning on cancel or failed write |
| IMP-04 · Gate 3 | Repeat, overlap, manual reconciliation, separate identical purchases, reversible movements and reviewed learning. $1,000 transfer and $500 payment leave $80 spending and $0 income |

## Constraints and decisions

[Phase 3 review](../03-ledger-and-categories/03-REVIEW.md) requires strict field lists, unique per-account sources, explicit decisions ahead of rules and exact learned signals, preserved settlement and separate predictions. LedgerVault checks revision and replays one journal into a single VaultService transaction. Keep this single-writer assumption, lock handling and 64 MiB whole-backup ceiling. Keep private data out of storage outside the encrypted record, requests, URLs, caches and diagnostics. No raw attachments or passwords in history.

Bank layouts vary and production statement samples are unavailable under the synthetic-only rule. Publish tested formats and boundaries. Prefer conservative mapping to guessing. Match scores are evidence levels, never automatic deletion. Review is for one posted calendar month across selected accounts, with explicit exclusions for out-of-period lines. Unknown layouts need user confirmation. Preserve both sides of transfers. No OCR, live bank connections, cloud processing, model integration, unrelated product surfaces, changes to experiments or work beyond the authorised requirements. Phase 1 UAT 4–7 remain postponed and optional physical Touch ID remains untested.
