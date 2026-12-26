# MrBuck

A Singapore-first budgeting PWA with private, on-device financial guidance.

**Phase 8 production PWA (`UX-01`, `UX-02`, `DASH-01`, `DASH-02`) is complete locally on `yunru/interface-and-brand` (automated & visual Chrome verification PASS; optional human VoiceOver/mobile PWA UAT in `08-UAT.md`).** Phase 9 remains gated. Earlier postponed physical-device checks (Phase 1 Tests 4–7, optional Phase 2 Touch ID, Phase 5 20-goal timing, Phase 6 mobile Gate 2, and Phase 7 physical reconnect/mobile-network checks) remain open without waivers or passes. See [project state](.planning/STATE.md) for progress, postponement record, and approval boundaries.

## Planning documents

- [Project scope and decisions](.planning/PROJECT.md)
- [Product journeys and visual identity](.planning/PRD.md)
- [Requirements and phase mapping](.planning/REQUIREMENTS.md)
- [Architecture proposal](.planning/ARCHITECTURE.md)
- [Technical research and sources](.planning/research/SUMMARY.md)
- [Nine phases and acceptance criteria](.planning/ROADMAP.md)
- [Project state](.planning/STATE.md)

The authoritative planning files live in this repository’s hidden .planning directory.

## Production PWA (Phase 8)

Run the local spending-first MrBuck PWA using synthetic financial data only:

```sh
npm run dev        # Development server on http://localhost:5173/
npm run build      # Production build to dist/app/
npm run preview    # Strict-CSP + service-worker preview on http://localhost:4178/
```

See [Phase 8 verification](.planning/phases/08-interface-and-brand/08-VERIFICATION.md), [independent review](.planning/phases/08-interface-and-brand/08-REVIEW.md), and [interactive UAT runbook](.planning/phases/08-interface-and-brand/08-UAT.md).

## Ledger and categories

Use [the portable domain](src/domain/index.ts) for previews and [LedgerVault](src/adapters/storage/ledger-vault.ts) for approved encrypted batches. Read the [contract and limitations](.planning/phases/03-ledger-and-categories/03-REVIEW.md). Run `npm run check`, `npm test`, `npm run test:browser` and `npm run test:phase1`. The browser suites use a local Chrome installation.

## Statement review

Use Node 26 and npm 12 for the verified setup. Run `npm ci --ignore-scripts --allow-remote=root` to permit the direct, integrity-pinned SheetJS CE archive. Start `npm run harness:phase2` and use the localhost address printed by Vite. Use synthetic data only.

1. Set up or unlock a test vault. Open **Statement review**. On a new vault, optionally approve sample categories and reopen the review.
2. Select or enter an account, choose January 2026, select `tests/fixtures/text.pdf` and click **Read locally**. Expect an 80.02 SGD debit and matching control. Add another account's file or use a separate review for a second month.
3. Expand **Correct or classify** to edit fields. Split with `food=-40,travel=-40.02` if sample categories exist. Use **Update preview**. Resolve flags before approval. Cancel discards the draft. Approval writes one encrypted batch.
4. Reopen and select the same file and account to verify the skip. Use **Undo match** then reimport to revisit an overlap, or undo a transfer and select the corrected pair. For unknown layouts choose a header row (0 for none), map distinct columns and confirm the amount convention. Use a values-only UTF-8 CSV if extraction fails.

For the test password and fixture provenance see [synthetic generator](tests/fixtures/statements.swift). See [exact coverage](.planning/phases/04-statement-ingestion/04-VERIFICATION.md) and [review](.planning/phases/04-statement-ingestion/04-REVIEW.md). Run `npm audit` alongside the regression commands above.

## Experimental platform lab

See the [local runbook](experiments/phase1/README.md) and [measured evidence](.planning/phases/01-platform-feasibility/EVIDENCE.md). This Phase 1 harness uses synthetic examples only. Physical acceptance is incomplete.

## Financial planning · physical verification pending

Run `npm run harness:phase2` on localhost. Use synthetic data and set up or unlock the vault. Add ledger categories if needed, choose a planning month and open the planner. Questions can be skipped. Enter recurring income and commitments, inspect statement suggestions and compare goal priorities, dates or reservations. Reset returns to the approved version. Review headroom and missing information before approving. Reopen the planner after changes or imports. Review each account and preview rollover before approving close.

See [test results](.planning/phases/05-financial-planning/05-VERIFICATION.md) and [device benchmark instructions](.planning/phases/05-financial-planning/05-UAT.md).

## Device replication · physical verification pending

Run `npm run harness:phase2` and open `/sync.html` on the printed localhost origin in two separate browser profiles. Use only synthetic data. This lab uses a separate database and a fixed test passphrase. Open both vaults, create the example plan on one device, scan its QR in the other, compare the codes and approve on both. Review incoming changes before applying. The receiving device can view the plan without model files.

See [automated evidence](.planning/phases/07-device-replication/07-VERIFICATION.md), [physical runbook](.planning/phases/07-device-replication/07-UAT.md) and [security limits](.planning/phases/07-device-replication/07-REVIEW.md).
