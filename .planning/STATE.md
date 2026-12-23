---
state_version: "1.0"
milestone: v1.0
status: phase_5_physical_timing_postponed
stopped_at: Phase 5 incomplete. Physical goal benchmark explicitly postponed.
last_updated: "2026-12-23T02:29:52Z"
last_activity: 2026-12-23
last_activity_desc: Implemented planning and verified review fixes. Physical timing remains open.
state_head: c077c3f
progress:
  total_phases: 9
  completed_phases: 3
  total_plans: 26
  completed_plans: 25
milestone_name: MrBuck Singapore MVP
---

# Project State

## Project Reference

See [PROJECT.md](PROJECT.md) updated 2026-12-21.

- **Core value:** Help beginners decide what they can spend while meeting goals, using private, reviewed records.
- **Current focus:** Phase 5 financial planning only.
- **Active branch:** `yunru/financial-planning` from `origin/main` at `9c8ecbe` (Phase 4 merged via PR #4).

## Current Position

- **Authorised phases:**
  - **Phase 1 (Platform feasibility):** **INCOMPLETE / POSTPONED** — 5/5 automated plans complete; Mac laptop UAT (Tests 1, 2, 3, 8) passed; mobile & network UAT (Tests 4, 5, 6, 7) explicitly **postponed to later** by user decision on 2026-12-22 (NOT passed and NOT waived). `experiments/phase1/` remains untouched and all 15 Phase 1 tests still pass (`npm run test:phase1`).
  - **Phase 2 (Encrypted storage — `SEC-01`, `SEC-02`):** **COMPLETE (Automated PASS; optional physical Touch ID check in `02-UAT.md`)** — portable `src/ports/` + `src/vault/` domain strictly separated from `src/adapters/` (`libsodium-wrappers-sumo@0.8.4`, `dexie@4.4.7`, WebAuthn PRF, system clock). All 3 Phase 2 acceptance criteria pass automated verification in Node/Vitest and real headless Google Chrome (including CDP WebAuthn PRF present/absent, reload/restart canary sweeps, 10,000-row clean-device recovery across both passphrase & recovery-key routes, zero old pairing identity activation, adversarial non-mutation, reminders, and key-without-copy guidance).
  - **Phase 3 only (LED-01, CAT-01, CAT-02):** Explicit user approval received 2026-12-22 to proceed with ledger and categories. **COMPLETE** on all three [automated criteria](phases/03-ledger-and-categories/03-VERIFICATION.md).
  - **Phase 4 only (IMP-01 through IMP-04):** Explicit approval received 2026-12-22. **COMPLETE** on all [three automated gates](phases/04-statement-ingestion/04-VERIFICATION.md).
  - **Phase 5 only:** Explicit user approval received 2026-12-23 for PRO-01, PLAN-01, PLAN-02, GOAL-01 and CLOSE-01.
  - **Phase 6 and later:** **NOT AUTHORISED** — do not discuss, research, plan, or implement without explicit user approval.
- **Latest automated baseline (2026-12-23, tested code `c077c3f`):**
  - PASS — `npm run check` (strict project, domain without platform types and isolated Phase 1).
  - PASS — `npm test` 79/79 including 1,000 goal scenarios, 10,000 generated cases, approved batch rollback, clean restore and session guards.
  - PASS — `npm run test:browser` 5/5 in real headless Chrome including private scenario reset, four file formats, statement review, ledger reload, storage, console and request monitoring.
  - PASS — `npm run test:phase1` 15/15. Phase 1 files remain unchanged.
  - PASS — `npm audit` zero vulnerabilities. [Measurements and evidence boundaries](phases/05-financial-planning/05-VERIFICATION.md).
- **Latest physical evidence:**
  - **Phase 1 (user-reported, 2026-12-21–22):** Mac Chrome 158 and Mac Safari 27.2 passed UAT Tests 1, 2, 3, 8; Tests 4–7 explicitly postponed to later.
  - **Phase 2:** Optional physical Touch ID hardware check on Mac Safari/Chrome (`npm run harness:phase2`, documented in `.planning/phases/02-encrypted-storage/02-UAT.md`) has not yet been run by the user.

Progress: 3/9 phases complete (33%). Phase 1 is incomplete. Phases 2, 3 and 4 passed their automated gates.

## Postponed Phase 1 Tests & Carry-Forward Risks

Per explicit user instruction on 2026-12-22, the following incomplete/blocked Phase 1 UAT tests remain **postponed to revisit later** (never silently dropped or marked passed):

1. **UAT Test 4 — Physical iPhone 17 (BLOCKED / POSTPONED):** Installed iOS Safari PWA matrix (`q4f16` & `q8`, offline restart, 5 batches, storage/persistence, PDF, recovery `D-03`–`D-06`, thermal/memory) over temporary trusted LAN HTTPS (`LAB_HOST=Chins-MacBook-Pro.local npm run serve -- --lan`).
2. **UAT Test 5 — Physical midrange Android (BLOCKED / POSTPONED):** Installed Android PWA matrix (per `D-01`, never substitute emulation).
3. **UAT Test 6 — Shared Wi-Fi two-device WebRTC pairing (BLOCKED / POSTPONED):** Mac ↔ physical mobile direct echo without relay.
4. **UAT Test 7 — Restricted / relay-only network (BLOCKED / POSTPONED):** Independently verified relay-only network explicit failure (per `D-01`, never substitute policy unit tests).
5. **Minor Mac Phase 1 telemetry still open:** Measurable peak memory on Mac Safari/Chrome and post-restart 5-batch `sample` JSON on Mac Chrome 158.

**Carry-forward risks:**
- **Unverified mobile PWA constraints:** Physical iPhone 17 and midrange Android Argon2id memory calibration (`64 MiB` vs `32 MiB`/`19 MiB` fallback), real Touch ID/Face ID WebAuthn PRF, storage eviction, and WebGPU/WASM inference remain unverified — revisit Phase 1 Tests 4–5 + Phase 2 mobile biometric/Argon2id check before Phase 6 (Embedded intelligence) or release, and Phase 1 Tests 6–7 before Phase 7 (Device replication) or release.
- **Physical Mac Touch ID check:** Real Chrome CDP WebAuthn PRF passed (`hasPrf: true` & `hasPrf: false`), and a 2-minute physical Touch ID UAT checklist is ready in `.planning/phases/02-encrypted-storage/02-UAT.md`.

## Postponed Phase 5 evidence

- **BLOCKED / postponed on 2026-12-23 at explicit user request.** Collect 20-goal p95 on each supported physical device later. No waiver or phase advancement. Continue automated testing.

## Outstanding Decisions

- **Production default quantisation (`D-02` — Phase 1 carry-forward):** Final platform support and default AI model selection (`q4f16` vs `q8`) await physical iPhone 17 and midrange Android comparisons.
- **Dependency/redistribution review before Phase 6:** Audit `onnx-community/Qwen3-0.6B-ONNX` conversion redistribution terms and pinned `onnxruntime-web` dev build prior to production adoption (Phase 2 added only ISC/Apache-2.0/MIT dependencies with 0 audit vulnerabilities).

## Accumulated Context

- **Phase 3 decisions:** Portable ES2023-only domain in `src/domain/`. Store signed minor units with currency and scale, local posted dates and exact splits. Keep transfer and reversal evidence. Explicit row decisions precede rules and exact confirmed patterns. Contradictions require review.
- **Vault integration:** `src/adapters/storage/ledger-vault.ts` stores a versioned approved journal as one encrypted transaction record. Use one active writer, reload on session loss and release projections on lock. Writes scale with history size. Whole-vault backup restore ceiling remains 64 MiB. See [review](phases/03-ledger-and-categories/03-REVIEW.md).


- **Phase 2 key decisions implemented:**
  - Cryptographic engine: `libsodium-wrappers-sumo@0.8.4` behind portable `CryptoEngine` port (`Argon2id13` with OWASP >=19 MiB / ops>=2 floor & <=256 MiB anti-DoS ceiling, `XChaCha20-Poly1305-IETF` AEAD with 24-byte random nonces & record/wrapper AAD, `crypto_secretstream_xchacha20poly1305` for `MRBKBAK1` streaming backups, deterministic X25519 public-key sealing for passphrase/recovery backup & recovery-key wrappers so raw passphrases and recovery keys are never persisted).
  - Storage engine: `dexie@4.4.7` over IndexedDB behind `VaultStoragePort`, with single-transaction atomic `replaceVaultAtomic` / `putRecordsAtomic`, nested `AbortError -> QuotaExceededError` normalisation, opaque keys, AEAD-encrypted `deviceLocal` identity seed, and strict exclusion of `deviceLocal` / pairing credentials from backups and restores.
  - Biometric unlock: Optional WebAuthn PRF (`WebAuthnPrfAdapter`) with HKDF/BLAKE2b key unwrapping (bare biometric prompts cannot decrypt) and automatic passphrase fallback.
- Primary repository is `~/Documents/mrbuck`. Workflow is codified in [`AGENTS.md`](../AGENTS.md). GSD is removed and never used.
- `experiments/phase1/` remains strictly isolated and untouched.

## Session Handover (Codex / Antigravity / Gemini CLI)

- PR #4 includes fc3c0c7. The user authorised publishing the local commits to origin/yunru/financial-planning only. PR creation, merge and deployment remain unauthorised.

- Phase 5 implementation and automated reviews passed. [Physical timing](phases/05-financial-planning/05-UAT.md) postponed by explicit user request. GOAL-01 remains BLOCKED. Keep Phase 5 incomplete and all later work gated. See [verification](phases/05-financial-planning/05-VERIFICATION.md), [review](phases/05-financial-planning/05-REVIEW.md) and [local draft](phases/05-financial-planning/PR.md).
- Upstream and push target are origin/yunru/financial-planning. The PR base is origin/main at 9c8ecbe before publication. Follow the feature branch checks in AGENTS.md §8 for future branches.
- After physical evidence, recheck all gates before producing the full report, final PR description and continuation prompt. The user requested this exact completion question, including the repeated number, only when verified: “Phase 5 is complete. Do you approve proceeding to Phase 5?” This cannot authorise a later phase.
