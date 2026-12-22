# Phase 2: Encrypted Storage — Verification Report

**Date:** 2026-12-22  
**Branch:** `phase-2-encrypted-storage`  
**Verified commit:** `28a098f`  
**Requirements:** `SEC-01`, `SEC-02`

## 1. Evidence Classification

All evidence below is strictly separated by provenance:

- **Automated evidence (EXECUTED & VERIFIED):**
  - `npm run check`: **PASS** (`tsc --noEmit` strict mode on `src/` & `tests/`, plus `tsc -p experiments/phase1`)
  - `npm test`: **PASS** (16/16 tests across 3 test files in `1.80 s`, Vitest 5.1.2 + `fake-indexeddb` + `libsodium-wrappers-sumo` 0.8.4)
  - `npm run test:browser`: **PASS** (2/2 E2E suites in `18.72 s`, Playwright-core 1.66.1 driving real headless Google Chrome `/Applications/Google Chrome.app` against local Vite 8.4.5 harness, real Chrome IndexedDB, Cache Storage, and CDP WebAuthn virtual authenticator `hasPrf: true` & `hasPrf: false`)
  - `npm run test:phase1`: **PASS** (15/15 Phase 1 regression tests in `5.55 s`, including isolated Chromium 159 platform probes; `experiments/phase1/` untouched)
  - `npm audit`: **PASS** (0 vulnerabilities across 88 packages)
  - `npx vite build --config vite.harness.config.ts`: **PASS** (`64 ms`, `index.js` `688.65 kB` raw / `237.37 kB` gzipped)
- **Physical-device evidence:** **NOT YET COLLECTED** — Real hardware Touch ID / Face ID WebAuthn PRF on physical Mac Safari / Mac Chrome (optional local UAT runbook in [`02-UAT.md`](02-UAT.md)) and physical iPhone 17 / midrange Android testing (explicitly postponed with Phase 1 UAT Tests 4–5).
- **User-reported evidence:** None yet for Phase 2.
- **Estimates / Assumptions:** None substituted for measured benchmarks.
- **Untested behaviour:** Physical mobile iOS Safari / Android Chrome Argon2id memory calibration (`64 MiB` vs `32 MiB`/`19 MiB` fallback) and real OS keychain biometric deletion recovery under mobile PWA suspension.

## 2. Acceptance Criteria Status (`.planning/ROADMAP.md`)

| # | Phase 2 Success Criterion | Status | Evidence |
|---|---|---|---|
| **1** | Inspect locked storage, browser caches and logs after restart. Find zero plaintext synthetic financial markers. Test timeout, passphrase fallback and biometric capability present and absent. | **PASS** *(Automated — real Chrome + Vitest; physical Touch ID hardware UAT optional/pending in `02-UAT.md`)* | `tests/vault-lifecycle.test.ts` & `tests/browser/phase2.browser.test.ts`: Real Chrome setup (64 MiB Argon2id), 5s inactivity auto-lock, full page reload/restart, exhaustive canary sweep over raw IndexedDB, `localStorage`, `sessionStorage`, Cache Storage, URL, console, and network (`0` hits, `0` external requests). Real Chrome CDP WebAuthn PRF tested both present (`hasPrf: true` — enroll + reload + biometric unlock without passphrase) and absent (`hasPrf: false` — passphrase fallback). Wrong PRF bytes rejected and fall back cleanly to passphrase. |
| **2** | Restore a 10,000-row synthetic vault on a clean device using each recovery route. Match every record, rule, preference and balance. No old pairing identity is activated. | **PASS** *(Automated — real Chrome + Vitest)* | `tests/backup-restore-10k.test.ts` & `tests/browser/phase2.browser.test.ts`: 10,000 synthetic SGD transactions + 50 rules + 12 preferences + 6 balances + 1 encrypted settings (`10,069` total records) + 2 active paired peers on source device. Exported `3.03 MB` `MRBKBAK1` streaming backup with zero plaintext canaries and zero peer IDs. Restored onto clean IndexedDB / clean Chrome contexts via **both** Passphrase route and Recovery-key route: 100% exact deep equality across all `10,069` records, `activePairingIdentities === 0`, fresh `deviceId !== sourceDeviceId`, and original recovery key continues working after passphrase-only restore. |
| **3** | Wrong credentials, truncation, corruption and quota failure leave the existing vault unchanged in every case. Verify configured reminders and that a key without a surviving copy gives clear guidance. | **PASS** *(Automated — real Chrome + Vitest)* | `tests/backup-restore-10k.test.ts`, `tests/vault-lifecycle.test.ts`, & `tests/browser/phase2.browser.test.ts`: Verified byte-for-byte / exact snapshot non-mutation on wrong passphrase, wrong recovery key, invalid checksum, 4 truncation offsets, bad magic, flipped ciphertext bit, trailing garbage, 2 GiB DoS KDF header, crafted `pairedPeers` payload, out-of-range `inactivityTimeoutMs`, Dexie `QuotaExceededError` & nested `AbortError -> QuotaExceededError`, and mid-replace interruption. Verified reminder schedule (`never_backed_up`, `snoozed`, `up_to_date` after export, `overdue`, failed-export non-mutation) and `KEY_WITHOUT_SURVIVING_COPY` diagnostic guidance. |

## 3. Measured Benchmarks (2026-12-22, Apple Silicon Mac, Node 26.13.1 & Chrome)

| Measurement | Environment | Measured Result |
|---|---|---|
| Argon2id calibration (`64 MiB`, `ops = 3`) | Node 26 / Vitest (`libsodium-wrappers-sumo@0.8.4`) | `104.0 ms` (tier 0 selected, no OOM fallback) |
| 10,000-row (`10,069` records) seed + encrypt | Node 26 + `fake-indexeddb` + Dexie 4.4.7 | `369.7 ms` |
| 10,000-row streaming backup export (`MRBKBAK1`) | Node 26 + `fake-indexeddb` | `76.5 ms` (`3,028,218` bytes / `2.89 MiB`) |
| 10,000-row clean-device restore (Passphrase) | Node 26 + `fake-indexeddb` | `336.3 ms` |
| 10,000-row clean-device restore (Recovery key) | Node 26 + `fake-indexeddb` | `345.6 ms` |
| 10,000-row seed + encrypt | Real headless Google Chrome IndexedDB (`64 MiB`, `ops = 3`) | `383.7 ms` |
| 10,000-row streaming backup export | Real headless Google Chrome IndexedDB | `211.3 ms` (`3,028,220` bytes / `2.89 MiB`) |
| 10,000-row clean-device restore (Passphrase) | Real headless Google Chrome IndexedDB | `672.2 ms` |
| 10,000-row clean-device restore (Recovery key) | Real headless Google Chrome IndexedDB | `576.9 ms` |
| Production browser bundle (`vite build`) | Vite 8.4.5 (`libsodium-wrappers-sumo` + `dexie` + Phase 2 vault) | `688.65 kB` raw / `237.37 kB` gzipped (`64 ms` build) |
