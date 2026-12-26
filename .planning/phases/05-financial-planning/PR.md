# feat(planning): review monthly budgets, competing goals and rollover locally

**Merged via PR #5 (`c5daca8`).** Physical benchmark evidence remains postponed; keep the Phase 5 gate open (no waiver).

## Changes

- Add optional monthly profile questions, estimated and confirmed inputs, statement evidence, multiple recurring incomes, conservative history-based suggestions and manual windfall review.
- Preview commitments, flexible spending, proposed extra allocations and provisional plan headroom. Preserve approved versions, reject stale proposals and reuse prior amounts only by choice.
- Simulate goal funding with manual reservations, priorities, deadlines, shortfalls and projected dates. Discard restores the approved scenario.
- Require account review at close. Reserve designated category carry before offsetting other overspending. Prevent duplicate closing and preserve reopen history.
- Store approved history in encrypted preferences behind the shared ledger writer guard. Invalidate open reviews on vault replacement. Add a synthetic-only local benchmark, browser privacy coverage, property tests and handover instructions.

## Verification

- [x] npm run check
- [x] npm test · 79/79 including 1,000 generated funding scenarios and existing property tests
- [x] npm run test:browser · 5/5 in Chrome
- [x] npm run test:phase1 · 15/15
- [x] npm audit · zero reported vulnerabilities
- [x] Independent review and regression fixes
- [ ] Supported-device 20-goal p95 ≤100 ms with zero inference. Explicitly postponed by the user. Automated Mac Chrome p95 was 0.10 ms.

[Evidence](05-VERIFICATION.md) · [Review](05-REVIEW.md) · [Physical runbook](05-UAT.md) · [Local setup](../../../README.md)

## Limitations and rollback

Synthetic evidence only. Projections assume steady contributions. One active writer, growing encrypted history and the existing backup ceiling remain constraints. Disable the planner entry point first if rollback is required. Preserve encrypted preferences, verified backups and compatible readers. Phase 1 mobile and networking tests remain postponed. Optional hardware Touch ID remains open.
