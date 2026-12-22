# feat(ledger): add deterministic accounts, categories and encrypted ledger history

## Summary

Implements LED-01, CAT-01 and CAT-02 on top of the merged Phase 2 vault. Users can record and correct historical and current entries, split amounts exactly, preserve evidence and reuse confirmed merchant decisions locally. This change covers the portable domain and encrypted adapter only.

## Changes

- Add strict ES2023-only TypeScript compilation for the domain and pin MIT-licensed fast-check 5.0.1 as a test dependency. No new runtime dependencies.
- Validate signed safe integer minor units, currency and scale, posted calendar dates and bank settlement. Use exact sums and reject incompatible units. Keep predictions out of actual totals.
- Support manual, statement and hybrid accounts. Link transfer and repayment evidence, retain both legs, reverse every allocation and preserve source corrections on replay.
- Manage categories, subcategories, editable and resettable colours, aliases and explicit rules. Respect scoped decisions, learn only from confirmations and queue ambiguous merchant, payer or MCC evidence.
- Save approved batches in one versioned encrypted record. Reject unexpected fields, stale revisions, concurrent writes on one service and invalid history. Preserve Phase 2 public APIs and data formats.
- Check vault session continuity around record I/O and backup export. Reject backups above the existing restore ceiling before updating the reminder.
- Add seeded properties, synthetic integration tests, Chrome privacy tests, research, review, verification and project handover updates.

## Verification

| Check | Result |
| --- | --- |
| `npm run check` | PASS, including DOM-free domain compilation |
| `npm test` | PASS, 39/39 including 10,000 generated cases and two clean recovery paths |
| `npm run test:browser` | PASS, 3/3 in headless Chrome, including locked storage and reload checks |
| `npm run test:phase1` | PASS, 15/15. No changes under experiments/phase1/ |
| `npm audit` | PASS, zero reported vulnerabilities |
| `git diff --check origin/main` | PASS |

The PRD example yields SGD 80 spending and zero income. No plaintext canaries were detected in the tested surfaces. See [verification and measurements](03-VERIFICATION.md) and [independent review](03-REVIEW.md).

## Review locally

Use Node 26.13.1 or a compatible version and a local Chrome installation. Run `npm ci --ignore-scripts` on a fresh checkout and run the checks above. Set `CHROME` to a non-default Chrome executable if needed. Inspect tests/ledger.test.ts, tests/categories.test.ts and tests/ledger-vault.test.ts for executable examples. All fixtures are synthetic. No deployment or external account is needed.

## Risks and rollback

The adapter assumes a single active writer. Review the current revision and release plaintext projections when locking. A lock after atomic persistence requires a fresh read. Each batch rewrites the encrypted history, including repeated source commands. Large histories may exceed the existing 64 MiB whole-vault recovery limit. Oversized exports now fail explicitly. Revert the isolated changes to roll back the application code. Preserve existing encrypted backups and the ledger record. Older builds cannot interpret the journal.

Phase 1 physical Tests 4–7 remain incomplete and postponed. Phase 2 physical Touch ID remains optional and unrun. UX-02 remains open beyond this colour data contract. No later phase is authorised.
