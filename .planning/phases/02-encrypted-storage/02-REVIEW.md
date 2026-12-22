# Phase 2: Encrypted Storage — Code, Architecture & Security Review

**Date:** 2026-12-22  
**Branch:** `phase-2-encrypted-storage`  
**Scope:** `src/ports/`, `src/vault/`, `src/adapters/`, `src/test-harness/`, `tests/`, `.planning/phases/02-encrypted-storage/`  
**Reviewed through commit:** `28a098f`

## 1. Findings & Verified Resolutions

| Severity | Finding | Root Cause | Resolution & Regression Evidence |
|---|---|---|---|
| **HIGH** | Device-local private identity seed stored in plaintext in IndexedDB (`deviceLocal.localIdentitySecretSeedB64`) | `createFreshDeviceLocalIdentity()` persisted the raw base64 32-byte X25519 seed in `deviceLocal`, violating `.planning/ARCHITECTURE.md` ("Keep keys out of persistent plaintext storage"). | Replaced with AEAD-encrypted seed (`encryptedIdentitySeedNonceB64`, `encryptedIdentitySeedCiphertextB64`) bound to `mrbuck:device-local:v1\|<vaultId>\|<deviceId>` under `VEK` (`28a098f`). Verified by regression test in `tests/vault-lifecycle.test.ts`. |
| **MEDIUM** | Untrusted `inactivityTimeoutMs` in backup payload lacked bounds validation | `validateInnerPayload()` only checked `Number.isFinite`, allowing a crafted backup to set an extreme timeout and effectively disable auto-lock. | Enforced `Number.isInteger` and `[MIN_INACTIVITY_TIMEOUT_MS, MAX_INACTIVITY_TIMEOUT_MS]` in both `validateInnerPayload()` and `commitStagedRestore()` (`28a098f`). Covered by crafted-backup regression test in `tests/backup-restore-10k.test.ts`. |
| **MEDIUM** | `updateInactivityTimeout` split writes across two IndexedDB transactions | Called `putRecord()` and then `saveVaultMeta()`, creating a partial-update window if the second write hit `QuotaExceededError`. | Unified into one atomic `storage.putRecordsAtomic([settingsEnvelope], updatedMeta)` transaction (`28a098f`). Verified atomic rollback on `QuotaExceededError` in `tests/vault-lifecycle.test.ts`. |
| **MEDIUM** | `exportEncryptedBackup` mutated `lastBackupAt` before backup encoding succeeded | Persisted updated reminder settings prior to running `encodeEncryptedBackup()`, so a failed export could advance `lastBackupAt`. | Moved `lastBackupAt` update in-memory prior to encoding and persisted only after `encodeEncryptedBackup()` succeeds (`28a098f`). Verified by invalid-chunk-size regression test in `tests/vault-lifecycle.test.ts`. |
| **MEDIUM** | Nested Dexie `AbortError -> inner -> QuotaExceededError` missed by single-level check | Dexie wraps a thrown `AbortError` inside its own `DexieError`, nesting `QuotaExceededError` two levels deep. | Updated `isQuotaExceededError()` in `dexie-vault-storage.ts` to walk `.inner`/`.cause` up to depth 6 (`c5ac67b`). Verified in both `tests/backup-restore-10k.test.ts` and `tests/browser/phase2.browser.test.ts`. |
| **LOW** | `deriveSubkey` ignored salts shorter than 16 bytes; staged recovery restore could be re-committed after key zeroisation | `salt.length >= 16 ? ... : null` dropped short salts in extract phase; `commitStagedRestore` zeroised `suppliedRecoveryKeyBytes` without an explicit discard/reuse guard. | Normalised arbitrary salt lengths via BLAKE2b-256 in `deriveSubkey()`; added `discardStagedRestore()` and all-zero consumed-stage guard (`28a098f`). Verified in `tests/backup-restore-10k.test.ts`. |

## 2. Architecture, Portability & Regression Audit

- **Strict portable domain boundary:** Verified by automated static test (`tests/crypto-and-recovery.test.ts`) — zero imports or references to `dexie`, `libsodium`, `window`, `document`, `navigator`, `indexedDB`, `localStorage`, or `sessionStorage` exist in `src/ports/` or `src/vault/`.
- **Strict isolation from Phase 1:** `experiments/phase1/` was left completely untouched; `npm run test:phase1` passed **15/15** (including isolated Chromium 159 platform probes) with zero regressions.
- **Strict scope boundary:** Zero Phase 3+ ledger arithmetic, statement parsers, budget planners, AI inference, WebRTC sync protocols, or Phase 8 UI components were introduced.
- **Zero-server privacy boundary:** Real headless Chrome E2E tests monitored all network requests and console output across setup, lock, reload/restart, WebAuthn PRF, and 10,000-row backup/restore — **0** external requests and **0** synthetic financial canary leaks.

## 3. Residual Risks & Limitations

1. **JavaScript memory zeroisation is best-effort:** `sodium.memzero()` zeroes typed array buffers (`Uint8Array`), but JavaScript strings (such as user-typed passphrases or JSON text during `JSON.parse`/`JSON.stringify`) are immutable and remain in heap memory until garbage collected.
2. **Same-origin script trust:** As documented in `.planning/research/ARCHITECTURE.md`, browser storage encryption protects a locked vault at rest; compromised same-origin JavaScript during an unlocked session can read decrypted records. Production CSP, SRI/build provenance, and minimal dependencies remain Phase 9 release gates.
3. **Physical biometric & mobile hardware untested in Phase 2:** Automated Chrome E2E verified real WebAuthn PRF (`hasPrf: true` and `hasPrf: false`) via Chrome CDP virtual authenticator, which exercises the real browser WebAuthn API surface but does **not** substitute for physical Touch ID / Face ID hardware on macOS Safari, iPhone 17, or midrange Android. Mobile Argon2id memory limits (`64 MiB` vs `32 MiB` / `19 MiB` fallback) also remain unmeasured on physical mobile hardware until Phase 1 Tests 4–5 and Phase 2 physical checks are run.
4. **In-memory backup staging size cap:** Backups are validated in memory up to `64 MiB` plaintext (sufficient for ~200,000+ typical rows, ~3 MB for 10,000 rows). If future vaults exceed tens of megabytes on low-RAM mobile browsers, streaming directly into a dedicated IndexedDB staging table can replace in-memory buffering without changing the `MRBKBAK1` format.
5. **Known-advisory scope of `npm audit`:** `npm audit` reported 0 vulnerabilities across 88 packages on 2026-12-22; this reflects published advisories only and does not replace periodic supply-chain review.
