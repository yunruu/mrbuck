# Phase 5 verification · INCOMPLETE

Code c077c3f on yunru/financial-planning, based on PR #4 merge 9c8ecbe. Synthetic data only. [Roadmap](../../ROADMAP.md#phase-5-financial-planning) and [review findings](05-REVIEW.md).

| Criterion | Status | Evidence |
| --- | --- | --- |
| 1 · PRO-01 | PASS | Empty profile gives no invented baseline. Estimates, explicit statement confirmation, mismatched evidence rejection, later edits and voluntary reuse of prior estimates covered in planning, planning-vault and Chrome tests. |
| 1 · PLAN-01 | PASS | Multiple fixed and variable sources, incomplete history excluded, lower-half median with odd centre excluded, manual baseline, paid commitments, exceptional credits and bounded extra-income allocation. |
| 1 · PLAN-02 | PASS | Changing profile and ledger revisions, prior version retention, stale plan and ledger rejection, discard, lock, replacement vault, literal approval, backup restore and unchanged proposal suppression. No rejected changes persisted in the tested flows. |
| 2 · GOAL-01 arithmetic | PASS | 1,000 generated cases, fast-check seed 20261223. Exact conservation and override handling or explicit deficit. Priority, date, balance, projected shortfalls, scenario reset and approved revision tested. |
| 2 · GOAL-01 device timing | BLOCKED | Physical matrix postponed by user on 2026-12-23. [Runbook](05-UAT.md). No waiver. |
| 3 · Headroom and CLOSE-01 | PASS | $4,000 − $1,600 − $800 − $600 = $1,000, with paid rent counted once. $100 reserved plus $50 available against $80 overspending leaves a $30 gap. Missing or contradictory reviews rejected. Duplicate close prevented, reordered category carry preserved, unfunded carry rejected, dependent months protected and reopen history retained. |
| Portability and privacy regressions | PASS | Strict ES-only compilation, encrypted preferences, reload, Chrome canary checks for requests, console, browser stores and URLs, existing 10,000-case properties and lab tests. |

## Automated measurements

macOS 27.2.1, Node 26.13.1, npm 12.2.3, headless Chrome 159.0.8154.113.

- PASS · npm run check. No standalone lint or format script. git diff --check passed.
- PASS · npm test, 79/79 in 13 files, 1.65 s.
- PASS · npm run test:browser, 5/5 in four files, 14.65 s.
- PASS · npm run test:phase1, 15/15 in 5.525 s. No tracked lab changes.
- PASS · npm audit reported zero vulnerabilities.
- PASS · Vite harness build, 151 ms. Lazy planning chunk 21.13 kB minified and 8.01 kB gzip. Shared entry and parser assets still trigger the large-chunk warning. macOS time -l reported 135,430,144 bytes maximum resident set for the entire targeted goals test command, including tooling.
- Standalone synthetic benchmark in headless Chrome on this Mac. 20 goals, 20 warmups then 200 timed changes. Nearest-rank p95 0.10 ms, maximum 0.30 ms, checksum 1711600. Zero inference calls by construction. The bundled calculator imports only the portable goal and value code. Browser regression also rejects model resource requests. These timings exclude DOM rendering, storage and inference.

## Evidence boundaries

Physical results pending for the supported device matrix. No user-reported timing or estimated measurements. Assumptions include one active writer, reviewed complete recurring-month totals, stable savings rates for projected dates and honest account confirmation. Actual customer data, mobile memory pressure and physical browser performance are untested. Phase 1 tests 4–7 remain postponed and optional physical Touch ID is open.
