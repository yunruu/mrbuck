# Implementation plan

Reviewed before coding against [three exit criteria](../../ROADMAP.md#phase-5-financial-planning), [trust boundaries](../../ARCHITECTURE.md) and [scope](05-CONTEXT.md).

1. GOAL-01. Test and implement portable goal arithmetic in src/domain/planning. Check 1,000 seeded scenarios, reservations, infeasibility, projections and alternatives. Prepare a synthetic-only benchmark with no vault access.
2. PRO-01 and PLAN-01/02. Build portable profiles, statement suggestions, complete-month history and category projections. Verify skips, edits, windfalls, commitments, settlements, imports, changes and $1,000 headroom.
3. CLOSE-01. Test and implement account review, carry-only-once and close/reopen audit. Reproduce $30 gap. Block stale or incomplete closes.
4. All five. Integrate an encrypted, versioned, session-bound adapter in src/adapters/storage. Test races, rejection, cancellation, lock, restore and errors. Add local review and interactive scenario controls to src/test-harness with safe text rendering. Verify Chrome privacy, no inference and discard.
5. Run all mandatory commands and benchmark the supported devices. Independently review requirements, code, portability, threats, tests and docs. Fix findings and retest. Record each gate, preserving any missing physical evidence as BLOCKED.

Threats include stale proposals, double counting, unsafe numbers, accidental learning and leaking financial values. Keep drafts disposable, validate inputs, retain previous versions and require explicit approval. Roll back by disabling new controls while preserving encrypted history and compatible readers. Verify backups before migration.
