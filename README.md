# MrBuck

A Singapore-first budgeting PWA with private, on-device financial guidance.

**Phase 3 ledger and categories verified locally (22 December 2026).** Phase 1 Mac laptop checks passed; remaining Phase 1 mobile/network UAT tests (Tests 4–7) are explicitly postponed to later. See [project state](.planning/STATE.md) for progress, postponement record, and approval boundaries.

## Planning documents

- [Project scope and decisions](.planning/PROJECT.md)
- [Product journeys and visual identity](.planning/PRD.md)
- [Requirements and phase mapping](.planning/REQUIREMENTS.md)
- [Architecture proposal](.planning/ARCHITECTURE.md)
- [Technical research and sources](.planning/research/SUMMARY.md)
- [Nine phases and acceptance criteria](.planning/ROADMAP.md)
- [Project state](.planning/STATE.md)

The authoritative planning files live in this repository’s hidden .planning directory.

## Ledger and categories

Use [the portable domain](src/domain/index.ts) for previews and [LedgerVault](src/adapters/storage/ledger-vault.ts) for approved encrypted batches. Read the [contract and limitations](.planning/phases/03-ledger-and-categories/03-REVIEW.md). Run `npm run check`, `npm test`, `npm run test:browser` and `npm run test:phase1`. The browser suites use a local Chrome installation.

## Experimental platform lab

See the [local runbook](experiments/phase1/README.md) and [measured evidence](.planning/phases/01-platform-feasibility/EVIDENCE.md). This Phase 1 harness uses synthetic examples only. Physical acceptance is incomplete.
