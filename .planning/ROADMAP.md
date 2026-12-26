# MrBuck roadmap

## Overview

Singapore balanced MVP · Horizontal layers · 9 phases · 25 requirements

**Phase 1 authorised on 21 December 2026; Phase 2 authorised on 22 December 2026 by explicit user override while postponing remaining Phase 1 mobile/network UAT tests (Tests 4–7) to revisit later.** See [approval, postponement record and scope](STATE.md). Phase 3 was explicitly authorised on 22 December 2026. Phase 4 alone was explicitly authorised on 22 December 2026 following PR #3. Phase 5 explicitly authorised on 23 December 2026. Physical timing postponed by user. Phase 6 authorised on 23 December 2026. Mobile Gate 2 postponed. Phase 7 alone authorised on 26 December 2026 after PR #6; physical reconnect and separate mobile-network checks postponed and PR #7 merged at `0619aa7`. **Phase 8 alone (`UX-01`, `UX-02`, `DASH-01`, `DASH-02`) explicitly authorised on 26 December 2026.** Phase 9 remains gated.

The order separates platform constraints, persistence, financial rules, ingestion, planning, inference, replication, interface and integration. Phase-specific verification reports contain the measured results. Begin only after explicit implementation approval. Each phase requires a written phase plan, source check, tests, verification evidence and state update. If a gate fails, record the failure and resolve it before dependent work.

## Phases

- [ ] **Phase 1: Platform feasibility** — establish device and privacy constraints.
- [x] **Phase 2: Encrypted storage** — persist and recover a vault *(automated PASS; optional physical Touch ID UAT in `02-UAT.md`)*.
- [x] **Phase 3: Ledger and categories** — enforce financial invariants.
- [x] **Phase 4: Statement ingestion** — extract, review and reconcile.
- [ ] **Phase 5: Financial planning** — calculate, simulate and close months.
- [ ] **Phase 6: Embedded intelligence** — explain and classify locally.
- [ ] **Phase 7: Device replication** — connect and merge without financial relays.
- [x] **Phase 8: Interface and brand** — present the services through an accessible PWA *(automated & visual Chrome inspection PASS; optional human VoiceOver/mobile PWA UAT in `08-UAT.md`)*.
- [ ] **Phase 9: Integration and release** — verify complete journeys and privacy.

## Phase Details

### Phase 1: Platform feasibility
**Goal:** Verify a viable local model, browser storage and direct connectivity path before committing to the stack.
**Depends on:** Implementation approval
**Requirements:** AI-01
**Success Criteria**:
1. Record OS, browser, hardware, available storage, model hashes, transfer size, peak memory where measurable and elapsed setup for one physical iPhone, one midrange Android and one laptop. Compare two quantisations. Require one passing configuration per platform or revisit support before proceeding.
2. Demonstrate a verified primary installation, interrupted download recovery, corrupt asset rejection, unsupported-device guidance and an offline restart. Complete five consecutive inference batches per supported device with zero crashes or thermal warnings.
3. Demonstrate persistence denied and granted where available, local password-protected PDF decoding, direct pairing on a shared network and explicit failure on a relay-only network. Record outcomes and revise assumptions.
**Plans:** 5. All use synthetic data and local processing. High-severity security findings block completion.

- [x] 01-01 · Wave 1 · Local runtime, pinned public assets, fixtures and test server
- [x] 01-02 · Wave 2 after 01-01 · Verified installation and recovery
- [x] 01-03 · Wave 2 after 01-01 · Worker inference and scoring
- [x] 01-04 · Wave 2 after 01-01 · Persistence, protected PDF and direct connectivity
- [x] 01-05 · Wave 3 after 01-02 through 01-04 · Offline PWA, browser verification and physical evidence

### Phase 2: Encrypted storage
**Goal:** Protect sensitive records, recover independent copies and survive interrupted writes.
**Depends on:** Phase 1
**Requirements:** SEC-01, SEC-02
**Success Criteria**:
1. Inspect locked storage, browser caches and logs after restart. Find zero plaintext synthetic financial markers. Test timeout, passphrase fallback and biometric capability present and absent.
2. Restore a 10,000-row synthetic vault on a clean device using each recovery route. Match every record, rule, preference and balance. No old pairing identity is activated.
3. Wrong credentials, truncation, corruption and quota failure leave the existing vault unchanged in every case. Verify configured reminders and that a key without a surviving copy gives clear guidance.
**Plans:** 6 tasks (`02-01`..`02-06`) complete in `.planning/phases/02-encrypted-storage/02-PLAN.md` (verified in `02-VERIFICATION.md` & `02-REVIEW.md`).

### Phase 3: Ledger and categories
**Goal:** Provide deterministic money and classification services independent of the UI.
**Depends on:** Phase 2
**Requirements:** LED-01, CAT-01, CAT-02
**Success Criteria**:
1. Across 10,000 generated cases, conserve every cent through edits, splits and reversals. Reject invalid splits and unsupported currency aggregation. No predicted row enters actual totals.
2. Exercise all three account modes, historical edits, category and subcategory changes, aliases and rule precedence. Repeated imports preserve explicit corrections. One-time exceptions alter zero later predictions.
3. Identical names with different evidence remain reviewable. Repeated confirmed merchants bypass model calls in every unambiguous test case.
**Plans:** [5/5 tasks](phases/03-ledger-and-categories/03-PLAN.md) complete. [Verification](phases/03-ledger-and-categories/03-VERIFICATION.md) and [review](phases/03-ledger-and-categories/03-REVIEW.md) passed.

### Phase 4: Statement ingestion
**Goal:** Convert supported files into reversible, reviewed ledger changes.
**Depends on:** Phase 3
**Requirements:** IMP-01, IMP-02, IMP-03, IMP-04
**Success Criteria**:
1. Test at least two representative layouts or periods per bank family and account type, covering deposits and cards across three families. Include POSB. Test all four input formats across the suite plus unknown layouts, wrong passwords and image-only PDFs. Publish exact coverage.
2. Every source transaction is represented or flagged. All committed dates, signs and amounts match reviewed fixtures. Unresolved control differences block confirmation. Cancellation and simulated interruption add zero partial batches.
3. Repeat and overlap imports, reconcile manual entries and retain legitimate identical purchases. Verify $80 spending and $0 income in the transfer example. Correct a mismatch, undo it and test learned behaviour on a later file.
**Plans:** [5/5 tasks complete](phases/04-statement-ingestion/04-PLAN.md). See [coverage and evidence](phases/04-statement-ingestion/04-VERIFICATION.md) and [review](phases/04-statement-ingestion/04-REVIEW.md).

### Phase 5: Financial planning
**Goal:** Calculate proposed plans, goal effects and rollover without model arithmetic.
**Depends on:** Phase 3
**Requirements:** PRO-01, PLAN-01, PLAN-02, GOAL-01, CLOSE-01
**Success Criteria**:
1. Cover skipped questions, estimates, confirmed prefills, fixed and irregular income, windfalls and changed circumstances. Zero unapproved mutations across reject, cancel and stale-version tests.
2. For 1,000 generated scenarios, respect available funds and manual reservations or report infeasibility. Recalculate 20 goals within 100 ms at the 95th percentile on each supported device, with zero inference calls.
3. Reproduce the PRD’s $1,000 headroom and $30 rollover gap examples exactly. Reclosing the same month produces no duplicate. Missing periods require confirmation and reopening preserves the audit trail.
**Plans:** [4/5 tasks complete](phases/05-financial-planning/05-PLAN.md). [Automated checks passed](phases/05-financial-planning/05-VERIFICATION.md). Physical timing BLOCKED by explicit postponement.

### Phase 6: Embedded intelligence
**Goal:** Deliver useful local suggestions with bounded resource use.
**Depends on:** Phases 1, 4 and 5
**Requirements:** AI-02, AI-03
**Success Criteria**:
1. Evaluate 300 labelled, merchant-disjoint examples with at least 100 unresolved after rules. Target 90% precision on suggested categories with at least 60% coverage of unresolved rows. Report abstentions and performance by category.
2. For 30 runs per supported device, target 95th percentile under 15 seconds for 20 ambiguous rows with a warm model. Report cold time separately. Cancellation stops further batches within 2 seconds. Idle workers terminate within 30 seconds.
3. Across 100 scenarios including misleading statement text, every displayed amount matches the calculation engine. Zero unapproved writes, invalid category IDs or remote inference requests. A failed suggestion leaves the review usable.
**Plans:** [5/5 automated tasks implemented](phases/06-embedded-intelligence/06-PLAN.md). [Automated Gates 1–3 + physical Mac Chrome 159 & Mac Safari 27.2 Gate 2 PASS](phases/06-embedded-intelligence/06-VERIFICATION.md) and [independent review](phases/06-embedded-intelligence/06-REVIEW.md) resolved; physical mobile Gate 2 explicitly postponed on 2026-12-26 ([runbook](phases/06-embedded-intelligence/06-UAT.md)).

### Phase 7: Device replication
**Goal:** Keep paired vaults consistent over authenticated direct channels.
**Depends on:** Phases 2 and 3
**Requirements:** SYNC-01, SYNC-02, SYNC-03
**Success Criteria**:
1. On a controlled reachable network, pair once and reconnect in 20 of 20 active sessions without rescanning. Target 95th percentile under 10 seconds to resume. Record separate mobile-network outcomes.
2. Across 100 interrupted, reordered and replayed sync sequences, peers converge after explicit conflict resolution. Revoked or changed identities and expired pairing codes receive zero new records from informed peers.
3. Verify a device without model assets reads a transferred plan and prompts only on AI use. Block direct traffic and verify no relay, a clear explanation and successful encrypted file transfer.
**Plans:** [4/5 tasks complete](phases/07-device-replication/07-PLAN.md). [Automated verification](phases/07-device-replication/07-VERIFICATION.md) and [review](phases/07-device-replication/07-REVIEW.md) passed after fixes. [Physical reconnect and mobile networks](phases/07-device-replication/07-UAT.md) BLOCKED · postponed on 26 December 2026 without waiver.

### Phase 8: Interface and brand
**Goal:** Connect service contracts to a minimal spending-first experience.
**Depends on:** Phases 4 through 7
**Requirements:** UX-01, UX-02, DASH-01, DASH-02
**Success Criteria**:
1. Review the buck, dollar-sign halo and wordmark at 32, 64 and 192 px for the icon and layouts at 360, 768 and 1440 px. No clipped controls or obscured amounts. Check keyboard navigation and screen-reader labels.
2. Verify every category can change and reset colour in budget, inflow and outflow views after reload, restore and sync. Test identical colours and low-contrast choices. Require visible labels, 4.5 to 1 ordinary text contrast and 3 to 1 meaningful graphic contrast.
3. Demonstrate widget changes, quick entry, review filters, scenario comparison and per-account coverage states. Exercise import, confirm, no activity, snooze and dismiss. Zero incomplete cases displayed as confirmed cash.
**Plans:** [8/8 tasks complete](phases/08-interface-and-brand/08-PLAN.md). [Verification](phases/08-interface-and-brand/08-VERIFICATION.md) and [independent reviews](phases/08-interface-and-brand/08-REVIEW.md) passed on `8847e16` (optional human VoiceOver/mobile PWA runbook in [08-UAT.md](phases/08-interface-and-brand/08-UAT.md)).

### Phase 9: Integration and release
**Goal:** Verify the complete MVP across installed browsers and enforce the privacy boundary.
**Depends on:** Phase 8
**Requirements:** SEC-03
**Success Criteria**:
1. Trace outbound requests and signalling during install, import, inference, pairing, backup, restore and update. Require zero financial payloads at servers, including encrypted data. Verify direct channel selection and inspect message schemas. Complete offline review after restart.
2. Meet the PRD study thresholds with 10 beginners. At least 8 complete the core flow within 10 minutes after setup, 9 identify provisional figures and 8 explain goal trade-offs. Reduce repeated manual classifications by at least 30% without accuracy regression.
3. Verify all 25 requirements, independent security review, migration rollback, model loss, quota exhaustion, blocked signalling and free-tier assumptions. Resolve every critical or high-severity defect before a separate release decision.
**Plans:** TBD

## Progress

| Phase | Plans complete | Status | Completed |
|---|---|---|---|
| 1. Platform feasibility | 5/5 | Incomplete — Mac UAT passed (4/8); Tests 4–7 postponed to later | — |
| 2. Encrypted storage | 6/6 | Complete (Automated PASS; optional physical Touch ID UAT in `02-UAT.md`) | 2026-12-22 |
| 3. Ledger and categories | 5/5 | Complete (automated PASS) | 2026-12-22 |
| 4. Statement ingestion | 5/5 | Complete ([automated PASS](phases/04-statement-ingestion/04-VERIFICATION.md)) | 2026-12-22 |
| 5. Financial planning | 4/5 | Incomplete · device timing postponed | — |
| 6. Embedded intelligence | 4/5 | Incomplete · automated + Mac Chrome/Safari PASS; physical mobile Gate 2 postponed | — |
| 7. Device replication | 4/5 | Incomplete · physical-device and mobile-network checks postponed | — |
| 8. Interface and brand | 8/8 | Complete ([automated & visual PASS](phases/08-interface-and-brand/08-VERIFICATION.md)) | 2026-12-27 |
| 9. Integration and release | 0/TBD | Pending | — |
