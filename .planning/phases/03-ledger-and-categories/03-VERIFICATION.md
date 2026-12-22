# Phase 3 verification · 22 December 2026

Tested code at `8138b83` on `yunru/ledger-and-categories` from `47e7100`. All data was synthetic. The three [roadmap](../../ROADMAP.md#phase-3-ledger-and-categories) criteria are automated.

| Gate | Status | Evidence |
| --- | --- | --- |
| 1 · LED-01, CAT-01 | PASS | tests/ledger.test.ts uses 10,000 fast-check cases, seed 20261222. Each exercises initial signed entry, prediction exclusion, edited amount, exact two-way allocation, off-by-one rejection, mixed JPY/SGD refusal, reversed allocations and zero net, income and spending. Separate examples cover integer overflow, Gregorian dates, zero, mixed-sign and fractional splits, scale mismatch, missing and supplied settlements. |
| 2 · LED-01, CAT-01, CAT-02 | PASS | tests/ledger.test.ts and tests/categories.test.ts cover historical edits and current entries in all three modes, categories and children, validated reusable colours and reset, alias and rule changes, conflicts and precedence. An exact source replay retains edits and decisions. A second genuine purchase survives. One-off decisions have zero effect on subsequent suggestions, even over prior learning. |
| 3 · CAT-02 | PASS | Changed payer, changed MCC, incomplete and conflicting evidence enter review. Exact normalized repeats resolve deterministically. Zero invocations of the unresolved-work spy. All 9,999 repeats of one confirmed entry bypass the review queue in the batch test. The domain has no model dependency. |
| Transfer and reversal evidence | PASS | Linking SGD 1,000 and SGD 500 movements leaves SGD 80 spending and zero income. Both legs remain accessible. Reject unbalanced, same-account, predicted and mixed-currency links, double reversals and edits to reversed entries. |
| Encrypted persistence and restore | PASS | tests/ledger-vault.test.ts uses real libsodium, Dexie and fake-indexeddb. Both credential paths restore entries, category data, aliases, decision scopes, account modes and rule behaviour. Six synthetic identifiers produce zero hits in raw storage and backup scans. Invalid, stale, competing, unapproved and quota-denied batches fail closed. Session and export bounds were tested separately. |
| Chrome privacy | PASS | tests/browser/ledger.browser.test.ts uses real headless Chrome. Confirmed classification and exact net survive reload. Zero merchant canary hits in locked IndexedDB, web storage, CacheStorage, page URL, monitored page requests and console. Zero unexpected page requests. Existing Phase 2 browser tests also pass. |
| Portability, audit and isolation | PASS | Strict project and ES2023-only domain compilation, isolated Phase 1 check and regressions, npm audit and git diff --check pass. No diff under experiments/phase1/. No dedicated lint or formatting script exists. |

## Automated measurements

Local Node 26.13.1, Vitest 5.1.2. Final `npm test` passed 39/39 in 1.76 s. `npm run test:browser` passed 3/3 in 14.62 s. `npm run test:phase1` passed 15/15 in 4.51 s. `npm run check` passed. `npm audit` reported zero vulnerabilities. Phase 1 printed its existing experimental TypeScript warning and a persistence result of false in isolated Chromium. The probe passed its expected behaviour checks.

A separate verbose run of the same 39 tests measured 237 ms for the 10,000-case property. For 10,000 synthetic ledger entries in one batch, validation plus encrypted write took 46.59 ms. Read, replay, review queue and totals took 41.80 ms. The encrypted backup measured 2,750,931 bytes. Peak process RSS was 220,640 KiB including test infrastructure. These are single observations with the test KDF, no device guarantees.

A Vite ES2023 library build with write disabled measured 11,877 bytes raw and 3,778 gzip for src/domain/index.ts. The adapter entry including domain code measured 12,791 raw and 4,095 gzip, with the existing VaultService injected. No external runtime imports in either output. Sizes overlap and should not be added.

## Evidence boundaries

- **Physical-device evidence** — No new hardware run required by the Phase 3 criteria. Phase 1 UAT Tests 4–7 remain BLOCKED and postponed. Optional Phase 2 physical Touch ID remains unrun.
- **User-reported evidence** — Earlier Mac UAT Tests 1, 2, 3 and 8 only. No Phase 3 user test claimed.
- **Estimated** — No added recurring infrastructure cost. No extrapolated speed or device measurements.
- **Assumed** — One active writer per vault, trusted caller approval and account-scoped source IDs stable across repeated input.
- **Untested** — Concurrent separate vault clients, physical mobile performance, unrehearsed Unicode versions, very large histories and real-world financial data. Browser observations cover the tested page. No inference runtime was invoked.
