# Phase 2: Encrypted Storage — Context & Scope

**Phase:** 2 of 9 (`02-encrypted-storage`)  
**Status:** Authorised on 2026-12-22 by explicit user override (see [`.planning/STATE.md`](../../STATE.md))  
**Branch:** `phase-2-encrypted-storage` (branched from `origin/main` at `f184845`)  
**Requirements:** `SEC-01`, `SEC-02`

## 1. Phase Goal

Protect sensitive financial records and personal settings in an encrypted local vault, support clean-device recovery across independent credential routes without activating prior device pairing identities, and survive interrupted writes, corrupt inputs, wrong credentials, and storage quota failures without corrupting existing data.

## 2. Requirements Traceability

| Requirement ID | Requirement Text (`.planning/REQUIREMENTS.md`) | Phase 2 Responsibilities |
|---|---|---|
| **SEC-01** | Require simple local security setup before storing financial data. Encrypt records and personal settings, support passphrase unlock, optional supported biometric unlock, inactivity lock and a recovery key. | Mandatory vault initialization before any record read/write; random 32-byte Vault Encryption Key (VEK) with independent passphrase (Argon2id), recovery key, and optional WebAuthn PRF wrappers; AEAD-encrypted record bodies and settings with unique nonces and AAD; inactivity lock with key zeroisation and projection clearing; passphrase fallback whenever biometric PRF is absent, cancelled, or fails. |
| **SEC-02** | Users can configure reminders, export encrypted backups and restore with a supported credential. Reject incomplete or altered files before replacing data and explain that a recovery key alone cannot recover missing records. | Encrypted backup reminder preferences and due-state evaluation; versioned streaming encrypted backup export (`secretstream`) recoverable via both passphrase and recovery key; staged validation and change preview before atomic replacement; rejection of wrong credentials, truncated/corrupted files, and quota failures without mutating existing vault; explicit exclusion of device-local pairing identities; clear diagnostic guidance when a recovery key has no surviving ciphertext. |

## 3. Binding Acceptance Criteria (`.planning/ROADMAP.md`)

1. **Zero plaintext leakage & unlock modes:** Inspect locked storage, browser caches, URLs, and logs after restart. Find zero plaintext synthetic financial markers. Test inactivity timeout, passphrase fallback, and biometric capability both present and absent.
2. **10,000-row clean-device recovery:** Restore a 10,000-row synthetic vault on a clean device using each recovery route (passphrase + backup; recovery key + backup). Match every record, rule, preference, and balance exactly. Verify no old pairing identity is activated.
3. **Adversarial resilience, reminders & recovery limits:** Wrong credentials, truncation, corruption, and quota failure leave the existing vault unchanged in every case. Verify configured backup reminders and verify that a recovery key without a surviving copy gives clear guidance.

## 4. Binding Architectural Invariants (`.planning/ARCHITECTURE.md` & `AGENTS.md`)

- **Portable domain boundary:** Isolate vault logic, cryptographic policies, recovery key format, backup framing, and reminder rules in strict TypeScript (`src/ports/`, `src/vault/`) with zero DOM, IndexedDB, or browser-storage dependencies so a future native shell can replace adapters individually.
- **Strict isolation from Phase 1:** Keep `experiments/phase1/` completely untouched so postponed Phase 1 UAT Tests 4–7 can be resumed cleanly later.
- **Storage eviction resilience (Phase 1 carry-forward):** Installed Mac Chrome 158 returned `Persistence false` while Mac Safari 27.2 returned `Persistence true`, reinforcing that browser storage is evictable and encrypted export/restore plus recovery-key clarity are first-class safety controls.
- **Zero-server boundary:** All cryptography, storage, backup generation, and restore validation execute strictly locally. No network transmission of financial data (even encrypted), no third-party scripts, no plaintext financial values in URLs, caches, IndexedDB keys, or logs.
- **Synthetic data only:** All tests and benchmarks use deterministic synthetic SGD fixtures.

## 5. Explicitly Out of Scope (Not Authorised)

The following belong to Phase 3+ and **must not** be designed, planned, or implemented in Phase 2:

- Ledger financial arithmetic, split conservation, double-entry/transfer reconciliation, or category classification rules (**Phase 3** — `LED-01`, `CAT-01`, `CAT-02`). Phase 2 stores opaque encrypted record payloads across typed vault collections (`transaction`, `rule`, `preference`, `balance`, `settings`) to prove storage, encryption, and restore invariants.
- Statement ingestion parsers for CSV, XLSX, or PDF (**Phase 4** — `IMP-01`..`IMP-04`).
- Income baselines, budget proposals, goal allocation simulators, or month-end rollover (**Phase 5** — `PRO-01`, `PLAN-01`, `PLAN-02`, `GOAL-01`, `CLOSE-01`).
- On-device LLM inference, categorisation, or explanations (**Phase 6** — `AI-02`, `AI-03`).
- WebRTC pairing protocols, signalling servers, sync conflict resolution, or revocation propagation (**Phase 7** — `SYNC-01`..`SYNC-03`). Phase 2 only models local device identity / pairing trust storage boundaries so it can prove backups never export or activate old pairing identities.
- Full MrBuck React PWA shell, visual identity, dashboard, or charts (**Phase 8** — `UX-01`, `UX-02`, `DASH-01`, `DASH-02`). Phase 2 includes only a minimal internal verification harness (`src/test-harness/`) for automated Chromium E2E and optional manual Safari/Chrome WebAuthn PRF verification.
- End-to-end release privacy audit and user studies (**Phase 9** — `SEC-03`).
- Re-running postponed Phase 1 mobile/network UAT Tests 4–7 (tracked separately in `.planning/STATE.md` to revisit later).
