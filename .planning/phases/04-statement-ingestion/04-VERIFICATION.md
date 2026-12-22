# Phase 4 verification · 22 December 2026

Branch `yunru/statement-ingestion`, tested code 226e21e, base a008bc0. All fixtures synthetic. [Exit criteria](../../ROADMAP.md#phase-4-statement-ingestion) and [review](04-REVIEW.md).

## Acceptance

| Gate and requirement | Status | Evidence |
| --- | --- | --- |
| 1 · IMP-01 local CSV, XLSX, plain and protected text PDF | PASS | Chrome parsed all four from local bytes, each yielding −8,002 SGD cents. Wrong and absent passwords, a raster-only PDF, malformed PDF, abort and password clearing covered. Parser tests reject corrupt encoding, quotes, formulas, hidden rows, multiple sheets, excessive ZIP sizes and changed member bytes. |
| 1 · IMP-02 three families, deposits and cards, two periods, POSB and unknown input | PASS | 16 combinations below. Every case decodes CSV, verifies controls and replays into the ledger. Headerless mapping exercised in Chrome. Generic mapping tests cover ambiguous dates, unsigned amounts, missing currency, unsafe precision, invalid fields, irregular lines and original FX. |
| 2 · IMP-03 completeness, posted dates, signs, exact totals and exceptions | PASS | 32 committed postings in the matrix. Irregular rows surface issues. Headerless row one retained. Plural, inline, malformed and conflicting totals covered. A 90 versus 80 discrepancy blocks approval even on exclusion. Corrections survive reimport and crossing months. |
| 2 · IMP-03 atomic approve, cancel, interruption and recovery | PASS | tests/statement-vault.test.ts covers explicit refusal, cancel, stale revision, lock/reunlock, snapshot isolation, quota and abort faults with unchanged raw snapshots, encrypted write and backup restore. Chrome exercises correction, exclusion from persistence on cancel, split approval, reload, repeat and lock cleanup. |
| 3 · IMP-04 duplicate, overlap, manual and genuine repeats | PASS | tests/review.test.ts retains two separate 8,000-cent purchases, matches manual entries, rejects source reuse, detaches an incorrect match, preserves original foreign amounts and skips repeats. Predictions remain separate. |
| 3 · IMP-04 movement, learning, correction and undo | PASS | Five legs/entries across three accounts yield 8,000 cents spending and zero income after linking 100,000 and 50,000 cents. Repeating adds zero changes. Undo restores both legs. A later file gains higher confidence after a corrected pair and loses it on unlink. Remembered category and one-off override tested separately. |
| Privacy, portability and regression | PASS | Strict project and platform-free domain builds, canary sweeps, encrypted restore, 10,000 generated cases and isolated lab tests. No tracked changes under experiments/phase1. |

## Exact layout coverage

Each row uses the named brand alone on line one and the listed columns on line two. Version 1. Both January and February 2026 contain a 15th debit of 80.02 SGD and a 16th credit of 50 SGD. Dates are day first. Card credits use CR. The final row reports total debit and credit. CSV coverage is exhaustive for this matrix. Other formats use the additional cases below.

| Brand | Deposit columns | Card columns | Periods per type |
| --- | --- | --- | --- |
| DBS | Transaction Date, Reference, Debit Amount, Credit Amount, Currency | Posting Date, Description, Amount, Currency | Jan, Feb |
| POSB | Same as DBS | Same as DBS | Jan, Feb |
| OCBC | Date, Description, Withdrawal, Deposit, Currency | Posting Date, Transaction Description, Amount, Currency | Jan, Feb |
| UOB | Date, Transaction Details, Withdrawals, Deposits, Currency | Post Date, Transaction Details, Amount, Currency | Jan, Feb |

Chrome additionally decoded UOB card CSV and XLSX with inert malicious markup, OCBC card text PDF and password-protected PDF with pipe-separated positioned text, all January 2026. The PDFs and image-only scan are reproducible with tests/fixtures/statements.swift. Unknown CSV mapping uses a headerless two-row example. Spreadsheet tests include a date serial. No claim of universal bank export compatibility.

## Automated results

macOS 27.2.1, Chrome 159.0.8154.113 headless, Node 26.13.1, npm 12.2.3. Final full run after fixes.

| Command | Result |
| --- | --- |
| `npm run check` | PASS · project, ES-only domain, isolated Phase 1 |
| `npm test` | PASS · 69/69 in 10 files, 1.78 s |
| `npm run test:browser` | PASS · 4/4 in 3 files, 15.14 s |
| `npm run test:phase1` | PASS · 15/15, 4.698 s |
| `npm audit` | PASS · zero reported vulnerabilities. CDN provenance checked separately |
| Vite build and compiled Chrome smoke | PASS · 157 ms build. A local text PDF enabled approval. Large chunk warning remains. |
| `git diff --check origin/main` | PASS · no whitespace errors. No standalone lint or formatting script configured. |

## Measurements

Single observations, no performance target inferred. Verbose targeted Chrome run after UI fixes measured file read through extraction at 77 ms CSV, 64 ms XLSX, 158 ms plain PDF and 146 ms protected PDF, in that order on the same page. The 1,000-row synthetic Node test measured 8 ms to preview and 8 ms to replay and preview a repeat. The entire targeted test command under macOS time -l reported 143,654,912 bytes maximum resident set size. This includes test machinery and does not measure browser peak memory.

Vite reported minified assets of 828.24 kB parser worker, 1,271.91 kB PDF worker, 32.35 kB review module (12.00 kB gzip) and 691.03 kB harness entry. Test-only build output remained in the ignored repository cache.

## Evidence boundaries

- **Physical-device evidence** · No new physical tests required by the Phase 4 roadmap. Headless automation on the Mac does not establish mobile or biometric behaviour.
- **User-reported evidence** · None new. Phase 1 Mac UAT 1, 2, 3 and 8 remain recorded separately.
- **BLOCKED / postponed** · Phase 1 UAT 4–7 remain incomplete by explicit user decision. Optional Phase 2 physical Touch ID remains open.
- **Estimates** · No estimated test results. No recurring parser service is required.
- **Assumptions** · One active vault writer. Users verify mapped fields, controls and match evidence. The 64 MiB overall restore limit still applies.
- **Untested** · Actual customer files, bank layout drift, other languages and encodings, mobile resource limits, browser peak memory and every possible adversarial file. The suite uses synthetic data only.
