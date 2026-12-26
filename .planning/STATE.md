---
state_version: "1.0"
milestone: v1.0
status: phase_8_complete
stopped_at: Phase 8 complete on yunru/interface-and-brand (tested revision 8847e16). All 3 roadmap criteria PASS on automated + visual Chrome inspection; independent reviews resolved; verification, UAT runbook, measurements, PR draft, and handover docs updated. Awaiting explicit user approval before pushing/PR or proceeding to Phase 9.
last_updated: "2026-12-27T00:18:00+08:00"
last_activity: 2026-12-27
last_activity_desc: Completed Phase 8 final browser re-verification (11/11 Chrome tests including local Qwen, 0 axe-core WCAG 2.2 AA violations, strict CSP + SW offline reload), fixed 360px visually-hidden table overflow and preview build mode (8847e16), inspected 32/64/192 px & 360/768/1440 px screenshots, and authored 08-VERIFICATION.md, 08-UAT.md, measurements.json, and PR.md.
state_head: 8847e16
progress:
  total_phases: 9
  completed_phases: 4
  total_plans: 44
  completed_plans: 41
milestone_name: MrBuck Singapore MVP
---

# Project State

## Project Reference

See [PROJECT.md](PROJECT.md) updated 2026-12-21.

- **Core value:** Help beginners decide what they can spend while meeting goals, using private, reviewed records.
- **Current focus:** **Phase 8 — Interface and brand only (`UX-01`, `UX-02`, `DASH-01`, `DASH-02`)**, explicitly authorised by the user on 2026-12-26. Phase 9 remains unauthorised.
- **Active branch:** `yunru/interface-and-brand` created with `--no-track` from `origin/main` at `c2b711c` (which includes merged Phase 7 PR #7 `0619aa7` and PR #9 `c2b711c`; PR #8 targeting `yunru/device-replication` remains open and untouched). Same-name upstream and push destination configured on `origin`.

## Current Position

- **Authorised phases:**
  - **Phase 1 (Platform feasibility):** **INCOMPLETE / POSTPONED** — 5/5 automated plans complete; Mac laptop UAT (Tests 1, 2, 3, 8) passed; mobile & network UAT (Tests 4, 5, 6, 7) explicitly **postponed to later** by user decision on 2026-12-22 (NOT passed and NOT waived). `experiments/phase1/` remains untouched and all 15 Phase 1 tests still pass (`npm run test:phase1`).
  - **Phase 2 (Encrypted storage — `SEC-01`, `SEC-02`):** **COMPLETE (Automated PASS; optional physical Mac Touch ID verification in `02-UAT.md` explicitly postponed to revisit later without waiver)** — portable `src/ports/` + `src/vault/` domain strictly separated from `src/adapters/`. All 3 Phase 2 acceptance criteria pass automated verification in Node/Vitest and real headless Google Chrome.
  - **Phase 3 only (`LED-01`, `CAT-01`, `CAT-02`):** **COMPLETE** on all three [automated criteria](phases/03-ledger-and-categories/03-VERIFICATION.md).
  - **Phase 4 only (`IMP-01` through `IMP-04`):** **COMPLETE** on all [three automated gates](phases/04-statement-ingestion/04-VERIFICATION.md).
  - **Phase 5 only (`PRO-01`, `PLAN-01`, `PLAN-02`, `GOAL-01`, `CLOSE-01`):** **INCOMPLETE** — automated gates pass and PR #5 merged (`c5daca8`), physical 20-goal `p95` timing explicitly postponed by user on 2026-12-23 without waiver ([evidence](phases/05-financial-planning/05-VERIFICATION.md), [runbook](phases/05-financial-planning/05-UAT.md)).
  - **Phase 6 only (`AI-02`, `AI-03`):** **INCOMPLETE / MOBILE GATE 2 POSTPONED** — `AI-03` PASS; automated Gate 1 (`93.41%` precision, `75.83%` coverage on 240 unresolved / 300 distinct synthetic merchants), automated Mac Chrome Gate 2 (`p95 = 1,592.1 ms`, cold `2,644.6 ms`, release `5.4 ms`, `0` remaining workers), **physical Mac Chrome 159 Gate 2 PASS** (`p95 = 1,603.1 ms`, cold `2,367.8 ms`, release `11.1 ms`, cancel `0.20 ms` / `0.10 ms`), **physical Mac Safari 27.2 Gate 2 PASS** (`p95 = 6,217 ms`, cold `2,833 ms`, release `3 ms`, cancel `0 ms` / `0 ms`), Gate 3 (`100/100` adversarial scenarios, real-model UI harness round-trip, `0` leaks, missing/tampered file resilience), and [independent review](phases/06-embedded-intelligence/06-REVIEW.md) resolved (`bb97015` 4 MiB chunked SHA-256, `2692457` physical benchmark server). Physical mobile Gate 2 (iPhone Safari & midrange Android Chrome) was **explicitly postponed by user on 2026-12-26** to handle separately later (NOT passed and NOT waived; [verification](phases/06-embedded-intelligence/06-VERIFICATION.md), [measurements](phases/06-embedded-intelligence/measurements.json), [runbook](phases/06-embedded-intelligence/06-UAT.md)).
  - **Phase 7 only (`SYNC-01`, `SYNC-02`, `SYNC-03`):** **INCOMPLETE / PHYSICAL POSTPONED** — automated verification and independent review passed and PR #7 merged into `origin/main` at `0619aa7`. `SYNC-02` and `SYNC-03` PASS; `SYNC-01` remains **BLOCKED** pending explicitly postponed physical-device reconnect and separate mobile-network verification (`07-UAT.md`, neither passed nor waived).
  - **Phase 8 only (`UX-01`, `UX-02`, `DASH-01`, `DASH-02`):** **COMPLETE (Automated + Visual Chrome Inspection PASS on `8847e16`; optional human VoiceOver/TalkBack & physical mobile PWA install spot-check in `08-UAT.md`).** All 3 roadmap criteria PASS; both independent reviews resolved ([review](phases/08-interface-and-brand/08-REVIEW.md), [verification](phases/08-interface-and-brand/08-VERIFICATION.md), [measurements](phases/08-interface-and-brand/measurements.json)). **Phase 9 remains NOT AUTHORISED.** All earlier physical-device postponements remain unchanged without waivers or passes.
- **Phase 8 evidence (2026-12-27, tested code `8847e16` including user icon refinement `256de9d`)** — [verification](phases/08-interface-and-brand/08-VERIFICATION.md), [measurements](phases/08-interface-and-brand/measurements.json), [review](phases/08-interface-and-brand/08-REVIEW.md), [runbook](phases/08-interface-and-brand/08-UAT.md).
  - **PASS** — `npm run check` (strict project, zero-DOM `tsconfig.domain.json` including `src/domain/presentation.ts`, isolated `experiments/phase1`).
  - **PASS** — `npm test`: `19/19` files, `110/110` tests (`1.72 s`), including 9 Phase 8 presentation, WCAG contrast, DASH-02 coverage, encrypted `UiPrefsVault`, and paired-device colour sync tests.
  - **PASS** — `MRBUCK_MODEL=experiments/phase1/.local npm run test:browser -- --reporter=verbose`: `7/7` files, `11/11` tests (`0` skipped, `92.08 s`) in real Chrome `159.0.8154.113` — 32/64/192 px icons, 360/768/1440 px responsive geometry (`0` overflow/clipped controls/obscured amounts), `0` `axe-core` WCAG 2.2 AA violations across 14 audited views/dialogs, identical & low-contrast `#FFFFF0` colour E2E across reload/restore/reset + inflow colour edit/reset, dashboard widgets/quick entry/filters/goal simulator/DASH-02 coverage actions, zero plaintext leaks after lock, and production `vite preview` strict CSP + `/sw.js` offline reload (`894 ms`).
  - **PASS** — `npm run test:phase1`: `15/15` (`5.62 s`); `npm audit`: `0` vulnerabilities; `npm run build` (`349 ms`, `0` `__MRBUCK_APP_TEST__` references, `1` `serviceWorker` registration) and `npm run build:sync` (`259 ms`).
- **Phase 7 evidence (2026-12-26)** — [verification](phases/07-device-replication/07-VERIFICATION.md), [measurements](phases/07-device-replication/measurements.json), [review](phases/07-device-replication/07-REVIEW.md).
  - **Automated PASS** — type checks, 101/101 unit and integration, 9/9 local-model Chrome, 15/15 isolated Phase 1, zero known audit vulnerabilities. Preview build and loopback HTTPS/WSS passed.
  - **SYNC-01 BLOCKED** — 20/20 Chrome reconnects at p95 586.8 ms on one Mac. The user explicitly postponed physical-device reconnect testing and separate mobile-network verification on 2026-12-26 to revisit later. Both remain required, with neither a pass nor a waiver.
  - **SYNC-02 and SYNC-03 PASS** — 100 portable and 100 encrypted disruption sequences, zero application frames on rejected credentials, local encrypted transfer and model-free secondary viewing.
- **Phase 6 automated baseline (2026-12-26, tested code `2692457`):**
  - PASS — `npm run check` (strict project, `tsconfig.domain.json` without platform types, and isolated `experiments/phase1`).
  - PASS — `npm test`: `15/15` files, `87/87` tests (`1.68 s`), including 4 MiB chunked SHA-256 verification & truncation tests, portable advice bounds, passive transfer-leg exclusion, signed/diff plan explanations, `session.ts` pre-validation, and all Phase 2–5 regressions.
  - PASS — `MRBUCK_MODEL=experiments/phase1/.local npm run test:browser`: `5/5` files, `6/6` tests (`92.34 s`) in real headless Chrome `159.0.8154.113`, plus standalone `ai-benchmark-server.mjs` Chrome E2E (`p95 = 1,547.1 ms`, `0` CSP/console errors, `404` traversal/POST).
  - PASS — `npm run test:browser` (without `MRBUCK_MODEL`): `4 passed | 1 skipped` (`5 passed | 1 skipped`, `14.79 s`), including missing & tampered model file manual-approval fallback.
  - PASS — `npm run test:phase1`: `15/15` (`5.66 s`). `experiments/phase1/` untouched.
  - PASS — `npm audit`: zero vulnerabilities.
  - PASS — Vite harness build (`357 ms`): lazy `model.worker` (`540.03 kB`, includes libsodium streaming SHA-256) + on-demand `ai-runtime/` (`26 MiB`). See [Phase 6 verification](phases/06-embedded-intelligence/06-VERIFICATION.md).
- **Latest physical evidence:**
  - **Phase 1 (user-reported, 2026-12-21–22):** Mac Chrome 158 and Mac Safari 27.2 passed UAT Tests 1, 2, 3, 8; Tests 4–7 explicitly postponed to later.
  - **Phase 2:** Optional physical Touch ID hardware check on Mac Safari/Chrome (`02-UAT.md`) not yet run.
  - **Phase 5:** Physical 20-goal `p95` timing explicitly postponed on 2026-12-23 (`05-UAT.md`).
  - **Phase 6 (user-reported, 2026-12-26):** Physical Mac Chrome 159 (`p95 = 1,603.1 ms`, cold `2,367.8 ms`, release `11.1 ms`, cancel `0.20 ms` / `0.10 ms`) and Physical Mac Safari 27.2 (`p95 = 6,217 ms`, cold `2,833 ms`, release `3 ms`, cancel `0 ms` / `0 ms`) passed all Gate 2 thresholds (`measurements.json`). Physical mobile Gate 2 (iPhone Safari & midrange Android Chrome) explicitly postponed by user on 2026-12-26 (`06-UAT.md`).

Progress: 4/9 phases fully complete (44%). Phases 1, 5, 6 and 7 passed their automated gates and remain incomplete pending physical device verification.

## Postponed Phase 1 Tests & Carry-Forward Risks

Per explicit user instruction on 2026-12-22, the following incomplete/blocked Phase 1 UAT tests remain **postponed to revisit later** (never silently dropped or marked passed):

1. **UAT Test 4 — Physical iPhone 17 (BLOCKED / POSTPONED):** Installed iOS Safari PWA matrix (`q4f16` & `q8`, offline restart, 5 batches, storage/persistence, PDF, recovery `D-03`–`D-06`, thermal/memory) over temporary trusted LAN HTTPS (`LAB_HOST=Chins-MacBook-Pro.local npm run serve -- --lan`).
2. **UAT Test 5 — Physical midrange Android (BLOCKED / POSTPONED):** Installed Android PWA matrix (per `D-01`, never substitute emulation).
3. **UAT Test 6 — Shared Wi-Fi two-device WebRTC pairing (BLOCKED / POSTPONED):** Mac ↔ physical mobile direct echo without relay.
4. **UAT Test 7 — Restricted / relay-only network (BLOCKED / POSTPONED):** Independently verified relay-only network explicit failure (per `D-01`, never substitute policy unit tests).
5. **Minor Mac Phase 1 telemetry still open:** Measurable peak memory on Mac Safari/Chrome and post-restart 5-batch `sample` JSON on Mac Chrome 158.

**Carry-forward risks:**
- **Unverified mobile PWA & AI constraints:** Physical iPhone 17 and midrange Android Argon2id calibration, Touch ID/Face ID WebAuthn PRF, storage eviction, and WebGPU/WASM inference & weight-upload RAM budgets remain unverified on mobile hardware (SHA-256 verification peak heap is now bounded to 4 MiB chunks via `bb97015`).
- **Optional Phase 2 physical Mac Touch ID:** Explicitly postponed by user on 2026-12-26 to revisit later (`02-UAT.md`), no pass or waiver.
- **Phase 5 physical goal timing:** Postponed on 2026-12-23 (`05-UAT.md`), no pass or waiver.
- **Phase 6 physical mobile Gate 2:** Explicitly postponed by user on 2026-12-26 (ready in `.planning/phases/06-embedded-intelligence/06-UAT.md`; physical Mac Chrome 159 & Mac Safari 27.2 passed), no pass or waiver.
- **Phase 7 physical-device reconnect and separate mobile-network verification:** Explicitly postponed by user on 2026-12-26 (`07-UAT.md`; automated verification and independent review passed and PR #7 merged at `0619aa7`), no pass or waiver.

## Outstanding Decisions

- **Production default quantisation (`D-02` — Phase 1 carry-forward):** Final platform support and default AI model selection (`q4f16` vs `q8`) await physical iPhone 17 and midrange Android comparisons.
- **Model redistribution & runtime release review:** `onnx-community/Qwen3-0.6B-ONNX` (rev `79346d37`) has no card licence or `LICENSE`/`NOTICE` file — maintain redistribution hold (user-selected local files only). `onnxruntime-web` uses a pinned dev build requiring release review and retesting before production.
- **Phase 8 UI stack & packaging (RESOLVED):** Implemented production PWA with React 19.3.1 + Vite 8.4.5 strictly inside `src/app/`, preserving zero-DOM strict TypeScript in `src/domain/presentation.ts`, custom accessible CSS/DOM charts, user-refined 2D buck + angled antler `$` SVG/PNG/maskable icons (`256de9d`), and allowlisted `public/sw.js`.

## Accumulated Context

- **Phase 7 decisions:** Authenticated direct WebRTC replication (`src/adapters/replication/`, `src/domain/replication.ts`), encrypted file fallback, model-free secondary device viewing, and merged into `origin/main` via PR #7 (`0619aa7`). PR #9 (`c2b711c`) merged `.DS_Store` ignore into `origin/main`; PR #8 targeting `yunru/device-replication` remains open and untouched.
- **Phase 6 decisions:** Portable advice domain in `src/domain/advice.ts` (`unresolved`, `categoryRequest`, `explanationRequest`, `decode`, `describe`). Local-only WebGPU worker in `src/adapters/intelligence/` (`assets.ts`, `model.worker.ts`, `session.ts`) + static 3-file runtime allowlist in `vite.ai.ts`. Mean-centered PMI logit calibration with forward/reverse order averaging (`0.5`-nat abstention margin) and automatic `letterMode` fallback on overlapping first tokens. Strict `self.fetch` + `env.fetch` lockdown, finite-logit guards, `navigator.gpu.requestAdapter()` check before hashing, immediate worker termination on completion/cancel/edit/approval/lock/pagehide. See [verification](phases/06-embedded-intelligence/06-VERIFICATION.md) and [review](phases/06-embedded-intelligence/06-REVIEW.md).
- **Phase 3–5 decisions:** Portable ES2023-only domain in `src/domain/` (`ledger.ts`, `ingestion/`, `planning/`). Versioned encrypted journals in `LedgerVault` and `openPlanning` sharing one writer gate per `VaultService` (whole-vault restore ceiling 64 MiB).
- **Phase 2 key decisions implemented:** `libsodium-wrappers-sumo@0.8.4` (`Argon2id13`, `XChaCha20-Poly1305-IETF`, `MRBKBAK1` streaming backups), `dexie@4.4.7`, optional WebAuthn PRF with passphrase fallback.
- Primary repository is `~/Documents/mrbuck`. Workflow is codified in [`AGENTS.md`](../AGENTS.md). GSD is removed and never used.
- `experiments/phase1/` remains strictly isolated and untouched.

## Session Handover (Codex / Antigravity / Gemini CLI)

- Active branch `yunru/interface-and-brand` is branched from `origin/main` (`c2b711c`, containing merged Phase 7 PR #7 `0619aa7`) with same-name upstream and push remote on `origin`. **PR #8 remains open and untouched.**
- **Phase 8 — Interface and brand (`UX-01`, `UX-02`, `DASH-01`, `DASH-02`)** is **COMPLETE** (tested code `8847e16` + documentation commit). All 3 roadmap criteria PASS on automated + visual Chrome inspection; both independent reviews resolved (`08-REVIEW.md`); `08-VERIFICATION.md`, `08-UAT.md`, `measurements.json`, and `PR.md` written.
- **Next gate:** Awaiting explicit user approval to push/create a PR for `yunru/interface-and-brand` and/or proceed to **Phase 9 — Integration and release (`SEC-03`)** (Phase 9 remains **NOT authorised**).
- Earlier Phase 1 Tests 4–7, optional Phase 2 Mac Touch ID (`02-UAT.md`), Phase 5 physical 20-goal timing (`05-UAT.md`), Phase 6 physical mobile Gate 2 (`06-UAT.md`), and Phase 7 physical-device reconnect and separate mobile-network verification (`07-UAT.md`) remain explicitly postponed to revisit later, without waivers or passes.
- Do not push, merge, deploy, or create a remote PR without explicit user approval. Do not modify or merge PR #7 or PR #8.
