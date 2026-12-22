# Phase 3 implementation plan

Reviewed against [roadmap criteria 1–3](../../ROADMAP.md#phase-3-ledger-and-categories), [architecture](../../ARCHITECTURE.md), [requirements](../../REQUIREMENTS.md) and [PRD](../../PRD.md) before implementation. Scope and traceability are in [context](03-CONTEXT.md). No new runtime dependency or vault schema change.

1. Pin the [researched](03-RESEARCH.md) generator. Add a strict ES-only compilation check for src/domain. Verify the existing baseline.
2. Write money and ledger tests, then implement portable values, accounts, historical edits, signed splits, reversals, settlement checks and paired transfers. Run 10,000 seeded generated cases exercising each invariant including prediction exclusion and currency rejection (LED-01, CAT-01).
3. Test and implement stable categories and children, colour defaults and reset, aliases, rules, scoped decisions and exact learned matches. Use stable source identity for replay, reject collisions and keep ambiguous rows reviewable. Check PRD examples and zero downstream calls on deterministic matches (CAT-01, CAT-02).
4. Connect through src/adapters using VaultService. Replay and validate changes before a single approved write. Test corrupt input, stale revisions, locked access, rollback, both recovery routes and plaintext canaries in synthetic storage and backup. Measure throughput and memory. Keep domain free of platform imports.
5. Independently review code, architecture, privacy, coverage, regressions and docs. Resolve findings and rerun checks, unit/integration, browser, Phase 1 and audit. Record evidence per criterion and update handover.

Risks include silent rounding, accidental training from exceptions, ambiguous identity, mutable input, partial writes and sensitive error messages. Test each boundary with synthetic data. Reject unknown versions and invalid mutations. Roll back code by reverting isolated commits, retaining the opaque record and encrypted backups. Prior builds cannot interpret Phase 3 data. Do not delete records to roll back.
