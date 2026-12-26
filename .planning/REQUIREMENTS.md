# MrBuck requirements

Balanced MVP · Scope approved for planning · See phase verification status below

## v1 Requirements

### Identity and access
- [x] **UX-01** Show MrBuck with a simple, cute, modern 2D buck and dollar-sign halo *(refined to angled antler dollar signs in `256de9d`)*. Use a blue shell and brighter accents in budget review and inflow/outflow charts.
- [x] **UX-02** Users can change and reset each category’s colour. Apply it consistently across charts, legends and reviews, including after sync and restore. Use text or symbols alongside colour.
- [ ] **SEC-01** Require simple local security setup before storing financial data. Encrypt records and personal settings, support passphrase unlock, optional supported biometric unlock, inactivity lock and a recovery key.
- [ ] **SEC-02** Users can configure reminders, export encrypted backups and restore with a supported credential. Reject incomplete or altered files before replacing data and explain that a recovery key alone cannot recover missing records.
- [ ] **SEC-03** Keep all financial information, prompts, statements and backups off servers, including relays and logs. Work offline after setup except for network-dependent pairing and transfers.

### On-device intelligence
- [ ] **AI-01** Primary setup requires a compatible open-source Hugging Face model. Check compatibility, show download size, verify assets, run a local test and explain failures. Preserve access to existing records if cached assets disappear.
- [ ] **AI-02** Use embedded AI for ambiguous categorisation and personalised explanations. Reuse rules first, batch work, allow cancellation and release idle resources. No continuous inference or remote fallback.
- [x] **AI-03** Calculate money deterministically. Validate AI output and show proposed changes and their effects for explicit approval before applying them.

### Profile and capture
- [x] **PRO-01** Users can skip onboarding questions, enter estimates and edit the profile anytime. Distinguish estimated, inferred and confirmed fields. Offer statement prefills for confirmation.
- [x] **LED-01** Users can add and edit past and current income and spending across manual, statement and hybrid accounts. Distinguish predicted recurring entries from recorded entries.
- [x] **IMP-01** Import local CSV, XLSX, text PDF and password-protected text PDF files. Never save the password. Explain unsupported scans and failed extraction.
- [x] **IMP-02** Support Singapore DBS/POSB, OCBC and UOB bank and credit card statements through independent adapters. Offer assisted field mapping for unfamiliar layouts and flag ambiguous dates, signs and currencies.
- [x] **IMP-03** Show all extracted rows, totals, exceptions and available control totals before saving. Users can correct, exclude, cancel or approve a whole month atomically.
- [x] **IMP-04** Flag duplicate imports, overlaps, manual matches, internal transfers and card repayments using evidence and confidence. Users can override and undo matches. Learn from corrections without double-counting movements.
- [x] **CAT-01** Users can manage categories, subcategories, merchant aliases and rules, and split a transaction while preserving its exact total.
- [x] **CAT-02** Classify using merchant, MCC and payer data when present. Remember confirmed corrections locally, respect one-time exceptions and explicit rules, and request review for ambiguous patterns.

### Everyday decisions
- [x] **DASH-01** Show spending headroom first, then goals, contextual insights and configurable widgets. Separate detailed views for budget review and inflows/outflows from the main dashboard.
- [x] **DASH-02** Show per-account freshness and coverage. Let users import, confirm records or no activity, defer or dismiss a reminder, and identify provisional figures when data is incomplete.
- [x] **PLAN-01** Handle multiple fixed and variable incomes. Suggest an editable conservative baseline, separate windfalls and require approval for proposed extra-income allocations.
- [x] **PLAN-02** Propose a personalised budget on onboarding and reassess after imports or financial changes. Explain differences and preserve prior versions. Reject stale approvals.
- [ ] **GOAL-01** Allocate savings across competing goals with targets, priorities, deadlines and overrides. Show shortfalls and alternatives. Users can visually simulate changes across goals and discard or approve a scenario.
- [x] **CLOSE-01** Configure rollover per category. Require record review before finalising incomplete months. Show surplus and overspending proposals for approval and prevent duplicate closing entries.

### Device continuity
- [ ] **SYNC-01** Pair through QR and approval once. Reconnect automatically when both apps are active, unlocked and reachable. Allow signalling and STUN only for connection setup. Show last sync, paired devices and revocation.
- [x] **SYNC-02** Keep independent offline copies. Reconcile queued changes, prevent replay, surface competing edits and support encrypted file transfer if a direct channel fails.
- [x] **SYNC-03** A newly paired secondary device can view transferred records, dashboards and plans before downloading the model. Require verified local installation for AI features.

## v2 Requirements

- **EXT-01** Add emergency fund planning, debt repayment, investment allocation, CPF and net worth progressively.
- **EXT-02** Add advanced analytics and a conversational assistant using the same calculation and approval controls.
- **EXT-03** Add OCR, scans, screenshots, receipts, payment confirmations and permission-dependent notification ingestion.
- **EXT-04** Extend banks, countries, currencies and native integrations through isolated adapters.

## Out of Scope

Full wealth management, portfolio tracking, live pricing, retirement projections, cloud financial storage or inference, financial relays and guarantees of always-on background sync.

## Traceability

| Requirement | Phase | Status |
|---|---|---|
| AI-01 | Phase 1 | Pending |
| SEC-01 | Phase 2 | Automated PASS (physical Touch ID / mobile UAT pending) |
| SEC-02 | Phase 2 | Automated PASS (physical mobile UAT pending) |
| LED-01 | Phase 3 | [PASS](phases/03-ledger-and-categories/03-VERIFICATION.md) |
| CAT-01 | Phase 3 | [PASS](phases/03-ledger-and-categories/03-VERIFICATION.md) |
| CAT-02 | Phase 3 | [PASS](phases/03-ledger-and-categories/03-VERIFICATION.md) |
| IMP-01 | Phase 4 | [PASS](phases/04-statement-ingestion/04-VERIFICATION.md) |
| IMP-02 | Phase 4 | [PASS](phases/04-statement-ingestion/04-VERIFICATION.md) |
| IMP-03 | Phase 4 | [PASS](phases/04-statement-ingestion/04-VERIFICATION.md) |
| IMP-04 | Phase 4 | [PASS](phases/04-statement-ingestion/04-VERIFICATION.md) |
| PRO-01 | Phase 5 | [PASS](phases/05-financial-planning/05-VERIFICATION.md) |
| PLAN-01 | Phase 5 | [PASS](phases/05-financial-planning/05-VERIFICATION.md) |
| PLAN-02 | Phase 5 | [PASS](phases/05-financial-planning/05-VERIFICATION.md) |
| GOAL-01 | Phase 5 | [BLOCKED · physical timing](phases/05-financial-planning/05-VERIFICATION.md) |
| CLOSE-01 | Phase 5 | [PASS](phases/05-financial-planning/05-VERIFICATION.md) |
| AI-02 | Phase 6 | [BLOCKED · mobile Gate 2 postponed (Mac Chrome/Safari PASS)](phases/06-embedded-intelligence/06-VERIFICATION.md) |
| AI-03 | Phase 6 | [PASS](phases/06-embedded-intelligence/06-VERIFICATION.md) |
| SYNC-01 | Phase 7 | [BLOCKED · physical-device and mobile-network verification postponed](phases/07-device-replication/07-VERIFICATION.md) |
| SYNC-02 | Phase 7 | [PASS · automated disruption and fallback](phases/07-device-replication/07-VERIFICATION.md) |
| SYNC-03 | Phase 7 | [PASS · model-free secondary](phases/07-device-replication/07-VERIFICATION.md) |
| UX-01 | Phase 8 | [PASS · automated & visual Chrome inspection](phases/08-interface-and-brand/08-VERIFICATION.md) |
| UX-02 | Phase 8 | [PASS · automated & visual Chrome inspection](phases/08-interface-and-brand/08-VERIFICATION.md) |
| DASH-01 | Phase 8 | [PASS · automated & visual Chrome inspection](phases/08-interface-and-brand/08-VERIFICATION.md) |
| DASH-02 | Phase 8 | [PASS · automated & visual Chrome inspection](phases/08-interface-and-brand/08-VERIFICATION.md) |
| SEC-03 | Phase 9 | Pending |

Coverage of v1 scope is 25 of 25. Verification is tracked by requirement above.
