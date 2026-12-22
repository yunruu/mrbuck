# Phase 4 completion report · 22 December 2026

## 1. Implementation summary

Local file selection, isolated decode, bank detection, field mapping, correction, matching and explicit monthly approval are available in the verification harness. Only reviewed records and minimal provenance enter the encrypted ledger.

## 2. Requirements coverage

IMP-01 covers CSV, XLSX and plain and password-protected text PDFs. IMP-02 covers DBS/POSB, OCBC and UOB deposits and cards with assisted mapping. IMP-03 covers complete preview and atomic approval. IMP-04 covers source identity, reversible reconciliation and learned evidence.

## 3. Acceptance criteria

| Roadmap gate | Status | Evidence |
| --- | --- | --- |
| 1 · Layouts and formats | PASS | 16 synthetic periods by brand and account type, all four formats, unfamiliar layouts, wrong password and scan failures |
| 2 · Integrity and atomicity | PASS | Exact dates and signed amounts, controls, exclusions, corrections, cancellation and interrupted write recovery |
| 3 · Reconciliation | PASS | Duplicates, overlaps, manual links, real identical purchases, correction, undo and later learning. $80 spending and $0 income |

[Full traceability](04-VERIFICATION.md#acceptance) and [coverage matrix](04-VERIFICATION.md#exact-layout-coverage).

## 4. Automated and physical tests

Strict compilation passed. Vitest 69/69, Chrome 4/4 and Phase 1 15/15 passed. npm audit reported zero vulnerabilities. Compiled smoke test passed. No new user-reported or physical evidence. Phase 1 UAT 4–7 remain BLOCKED and postponed. Phase 2 hardware Touch ID remains optional and open.

## 5. Measurements

Single Chrome runs took 77, 64, 158 and 146 ms for CSV, XLSX, PDF and protected PDF. In Node, 1,000 rows took 8 ms to preview and 8 ms to replay and preview again. [Measurement boundaries and asset sizes](04-VERIFICATION.md#measurements).

## 6. Architecture

A replaceable worker handles platform APIs. Strict portable code owns parsing semantics and matching. Account, file digest and row index prevent repeated effects without merging genuine equal purchases. Speculative replay and one revision-checked write keep review consistent with durable history.

## 7. Security and privacy review

Three independent reviews identified control, source ownership, corrected repeat, checksum and preview issues. [Fixes and regressions](04-REVIEW.md) passed. Chrome sweeps found no tested plaintext markers in requests, console, URLs, caches or storage. No change to vault cryptography.

## 8. Limitations and risks

Synthetic formats establish a finite contract. Real exports, mobile memory and browser peak allocation are unverified. Worker limits, explicit mapping, no OCR, one active writer and 64 MiB backup ceiling apply. JS strings cannot be reliably zeroised.

## 9. Recommendations

Keep current gates. Retain the synthetic matrix and expand it when a new layout can be represented safely. Keep measuring bundle and journal growth. No roadmap change proposed.

## 10. Setup and review

Run `npm ci --ignore-scripts --allow-remote=root` and `npm run harness:phase2` using the [local walkthrough](../../../README.md#statement-review). Exercise synthetic data only.

## 11. Local Git history

From a008bc0, e7f3dfd and ca3178c recorded approval and planning. 604d006 pinned dependencies. 97bdbbc through f59fca7 implemented and tested parsers, ledger, review and browser integration. 4ecf19d through 226e21e added review regressions and fixes. 6a76702 and following documentation commits record evidence and handover. No push, remote PR, merge or deployment.

## 12. Suggested PR

**feat(ingestion): review and reconcile Singapore statements locally**

[Complete Markdown description](PR.md).

## 13. Readiness

All Phase 4 gates passed with the stated evidence limits. Ready for the user's decision. No later work is authorised.
