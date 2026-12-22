---
state_version: "1.0"
milestone: v1.0
status: phase_2_complete_awaiting_phase_3_approval
stopped_at: Phase 2 (Encrypted storage) automated verification and security audit passed; awaiting user approval to proceed to Phase 3 (optional physical Touch ID UAT documented in 02-UAT.md; Phase 1 Tests 4–7 remain explicitly postponed to later)
last_updated: "2026-12-22T02:02:00Z"
last_activity: 2026-12-22
last_activity_desc: Completed Phase 2 encrypted storage (SEC-01, SEC-02) on branch phase-2-encrypted-storage with full automated Vitest + real-Chrome Playwright verification, 10k-row clean-device recovery, security audit fixes, and zero regressions in Phase 1.
state_head: 28a098f
progress:
  total_phases: 9
  completed_phases: 1
  total_plans: 11
  completed_plans: 11
milestone_name: MrBuck Singapore MVP
---

# Project State

## Project Reference

See [PROJECT.md](PROJECT.md) updated 2026-12-21.

- **Core value:** Help beginners decide what they can spend while meeting goals, using private, reviewed records.
- **Current focus:** **Phase 2 — Encrypted storage (`SEC-01`, `SEC-02`)** complete (all automated acceptance criteria PASS across Vitest + real Chrome E2E; independent security audit findings resolved); awaiting explicit user approval to proceed to **Phase 3 — Ledger and categories**.
- **Active branch:** `phase-2-encrypted-storage` (branched from `origin/main` at `f184845` after PR #1 merged Phase 1 to `main`; not yet pushed or merged).

## Current Position

- **Authorised phases:**
  - **Phase 1 (Platform feasibility):** **INCOMPLETE / POSTPONED** — 5/5 automated plans complete; Mac laptop UAT (Tests 1, 2, 3, 8) passed; mobile & network UAT (Tests 4, 5, 6, 7) explicitly **postponed to later** by user decision on 2026-12-22 (NOT passed and NOT waived). `experiments/phase1/` remains untouched and all 15 Phase 1 tests still pass (`npm run test:phase1`).
  - **Phase 2 (Encrypted storage — `SEC-01`, `SEC-02`):** **COMPLETE (Automated PASS; optional physical Touch ID check in `02-UAT.md`)** — portable `src/ports/` + `src/vault/` domain strictly separated from `src/adapters/` (`libsodium-wrappers-sumo@0.8.4`, `dexie@4.4.7`, WebAuthn PRF, system clock). All 3 Phase 2 acceptance criteria pass automated verification in Node/Vitest and real headless Google Chrome (including CDP WebAuthn PRF present/absent, reload/restart canary sweeps, 10,000-row clean-device recovery across both passphrase & recovery-key routes, zero old pairing identity activation, adversarial non-mutation, reminders, and key-without-copy guidance).
  - **Phase 3 and later:** **NOT AUTHORISED** — do not discuss, research, plan, or implement without explicit user approval.
- **Latest automated baseline (2026-12-22, commit `28a098f`):**
  - `npm run check`: **PASS** (strict TypeScript on `src/`, `tests/`, and `experiments/phase1/`)
  - `npm test`: **PASS** (16/16 Vitest unit, integration, 10k-row recovery, and adversarial tests in `1.80 s`)
  - `npm run test:browser`: **PASS** (2/2 real headless Google Chrome E2E suites in `18.72 s` — zero plaintext canaries after restart, 5s inactivity lock, CDP WebAuthn PRF present & absent + passphrase fallback, 10,000-row real IndexedDB restore across both routes, quota/truncation rollback, 0 external network requests)
  - `npm run test:phase1`: **PASS** (15/15 Phase 1 tests including isolated Chromium 159 platform probes)
  - `npm audit`: **PASS** (0 vulnerabilities across 88 packages)
  - `npx vite build --config vite.harness.config.ts`: **PASS** (`688.65 kB` raw / `237.37 kB` gzipped)
- **Latest physical evidence:**
  - **Phase 1 (user-reported, 2026-12-21–22):** Mac Chrome 158 and Mac Safari 27.2 passed UAT Tests 1, 2, 3, 8; Tests 4–7 explicitly postponed to later.
  - **Phase 2:** Optional physical Touch ID hardware check on Mac Safari/Chrome (`npm run harness:phase2`, documented in `.planning/phases/02-encrypted-storage/02-UAT.md`) has not yet been run by the user.

Progress: `[#---------] 11%` (Phase 2 complete on automated criteria; Phase 1 Tests 4–7 explicitly postponed; Phase 3 gated on user approval)

## Postponed Phase 1 Tests & Carry-Forward Risks

Per explicit user instruction on 2026-12-22, the following incomplete/blocked Phase 1 UAT tests remain **postponed to revisit later** (never silently dropped or marked passed):

1. **UAT Test 4 — Physical iPhone 17 (BLOCKED / POSTPONED):** Installed iOS Safari PWA matrix (`q4f16` & `q8`, offline restart, 5 batches, storage/persistence, PDF, recovery `D-03`–`D-06`, thermal/memory) over temporary trusted LAN HTTPS (`LAB_HOST=Chins-MacBook-Pro.local npm run serve -- --lan`).
2. **UAT Test 5 — Physical midrange Android (BLOCKED / POSTPONED):** Installed Android PWA matrix (per `D-01`, never substitute emulation).
3. **UAT Test 6 — Shared Wi-Fi two-device WebRTC pairing (BLOCKED / POSTPONED):** Mac ↔ physical mobile direct echo without relay.
4. **UAT Test 7 — Restricted / relay-only network (BLOCKED / POSTPONED):** Independently verified relay-only network explicit failure (per `D-01`, never substitute policy unit tests).
5. **Minor Mac Phase 1 telemetry still open:** Measurable peak memory on Mac Safari/Chrome and post-restart 5-batch `sample` JSON on Mac Chrome 158.

**Carry-forward risks into Phase 3+:**
- **Unverified mobile PWA constraints:** Physical iPhone 17 and midrange Android Argon2id memory calibration (`64 MiB` vs `32 MiB`/`19 MiB` fallback), real Touch ID/Face ID WebAuthn PRF, storage eviction, and WebGPU/WASM inference remain unverified — revisit Phase 1 Tests 4–5 + Phase 2 mobile biometric/Argon2id check before Phase 6 (Embedded intelligence) or release, and Phase 1 Tests 6–7 before Phase 7 (Device replication) or release.
- **Physical Mac Touch ID check:** Real Chrome CDP WebAuthn PRF passed (`hasPrf: true` & `hasPrf: false`), and a 2-minute physical Touch ID UAT checklist is ready in `.planning/phases/02-encrypted-storage/02-UAT.md`.

## Outstanding Decisions

- **Phase 3 authorisation gate:** Awaiting explicit user approval (`"Phase 2 is complete. Do you approve proceeding to Phase 3?"`) before discussing, researching, planning, or implementing Phase 3 (Ledger and categories — `LED-01`, `CAT-01`, `CAT-02`).
- **Production default quantisation (`D-02` — Phase 1 carry-forward):** Final platform support and default AI model selection (`q4f16` vs `q8`) await physical iPhone 17 and midrange Android comparisons.
- **Dependency/redistribution review before Phase 6:** Audit `onnx-community/Qwen3-0.6B-ONNX` conversion redistribution terms and pinned `onnxruntime-web` dev build prior to production adoption (Phase 2 added only ISC/Apache-2.0/MIT dependencies with 0 audit vulnerabilities).

## Accumulated Context

- **Phase 2 key decisions implemented:**
  - Cryptographic engine: `libsodium-wrappers-sumo@0.8.4` behind portable `CryptoEngine` port (`Argon2id13` with OWASP >=19 MiB / ops>=2 floor & <=256 MiB anti-DoS ceiling, `XChaCha20-Poly1305-IETF` AEAD with 24-byte random nonces & record/wrapper AAD, `crypto_secretstream_xchacha20poly1305` for `MRBKBAK1` streaming backups, deterministic X25519 public-key sealing for passphrase/recovery backup & recovery-key wrappers so raw passphrases and recovery keys are never persisted).
  - Storage engine: `dexie@4.4.7` over IndexedDB behind `VaultStoragePort`, with single-transaction atomic `replaceVaultAtomic` / `putRecordsAtomic`, nested `AbortError -> QuotaExceededError` normalisation, opaque keys, AEAD-encrypted `deviceLocal` identity seed, and strict exclusion of `deviceLocal` / pairing credentials from backups and restores.
  - Biometric unlock: Optional WebAuthn PRF (`WebAuthnPrfAdapter`) with HKDF/BLAKE2b key unwrapping (bare biometric prompts cannot decrypt) and automatic passphrase fallback.
- Primary repository is `~/Documents/mrbuck`. Workflow is codified in [`AGENTS.md`](../AGENTS.md). GSD is removed and never used.
- `experiments/phase1/` remains strictly isolated and untouched.

## Session Handover (Codex / Antigravity / Gemini CLI)

- **Last session:** 2026-12-22T02:02:00Z
- **Stopped at:** Phase 2 (`02-encrypted-storage`) implementation, independent security audit, regression fixes, and full automated verification (Vitest + real headless Google Chrome E2E + Phase 1 regression + Vite build + `npm audit`) are complete on branch `phase-2-encrypted-storage` (not pushed or merged).
- **Next step on resume:**
  1. Wait for user review of Phase 2 PR draft, optional physical Touch ID UAT (`.planning/phases/02-encrypted-storage/02-UAT.md`), and explicit approval to proceed to Phase 3 (or merge/push authorisation).
  2. Do **not** start Phase 3 until explicit user approval is recorded here.
  3. Keep postponed Phase 1 UAT Tests 4–7 visible until completed before Phase 6/7/release.
- **Resume files:** `.planning/STATE.md`, `.planning/phases/02-encrypted-storage/02-VERIFICATION.md`, `.planning/phases/02-encrypted-storage/02-REVIEW.md`, `.planning/phases/02-encrypted-storage/02-UAT.md`, `.planning/ROADMAP.md`
