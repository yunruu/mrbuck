# Phase 2: Encrypted Storage — Implementation Plan

**Phase:** 2 — Encrypted storage (`SEC-01`, `SEC-02`)  
**Branch:** `phase-2-encrypted-storage`  
**Alignment check:** Reviewed against `.planning/ROADMAP.md` (Phase 2 exit criteria), `.planning/REQUIREMENTS.md` (`SEC-01`, `SEC-02`), `.planning/ARCHITECTURE.md` (trust boundaries, components, vault & continuity), and `AGENTS.md` (portable TypeScript, zero server transmission, strict isolation from `experiments/phase1/`).

---

## 1. Objectives & Portable Architecture

Introduce the production `src/` tree with strict separation between portable domain/vault logic and replaceable browser adapters:

```text
src/
├── ports/
│   ├── clock.ts                  # Clock & scheduler interfaces
│   ├── crypto.ts                 # CryptoEngine port (Argon2id, XChaCha20-Poly1305, X25519 seal, secretstream, BLAKE2b, memzero)
│   ├── storage.ts                # VaultStoragePort (atomic transactions, encrypted records, device-local identity)
│   └── biometric.ts              # BiometricPrfPort (capability detection, enrollment, PRF evaluation)
├── vault/
│   ├── types.ts                  # Vault schemas, envelopes, collections, preferences, errors, restore preview
│   ├── recovery-key.ts           # 256-bit recovery key generator, Crockford Base32 + checksum, parser/normaliser
│   ├── kdf-policy.ts             # Device-tested Argon2id calibration, OWASP floor & anti-DoS upper bounds
│   ├── backup-format.ts          # Versioned streaming backup encoder/decoder (`MRBKBAK1`) + staged integrity validation
│   ├── reminders.ts              # Backup reminder policy, schedule validation & due-state calculation
│   ├── guidance.ts               # Plain-language diagnostics (recovery key without surviving copy, biometric fallback, locked state)
│   └── vault-service.ts          # Core VaultService: setup, lock/inactivity, unlock (passphrase/recovery/PRF), CRUD, export, staged atomic restore
├── adapters/
│   ├── crypto/
│   │   └── libsodium-crypto.ts   # libsodium-wrappers-sumo implementation of CryptoEngine
│   ├── storage/
│   │   ├── dexie-vault-storage.ts # Dexie v4 / IndexedDB atomic storage with QuotaExceededError normalisation
│   │   └── memory-vault-storage.ts # In-memory atomic storage + fault injection hooks for tests
│   ├── biometric/
│   │   └── webauthn-prf-adapter.ts # Browser WebAuthn PRF + HKDF-SHA256 adapter with clean fallback
│   └── runtime/
│       └── browser-clock.ts      # Real wall-clock & idle timer adapter
└── test-harness/
    ├── index.html                # Minimal Phase 2 browser verification harness (no Phase 8 UI)
    └── main.ts                   # Exposes vault setup/lock/unlock/PRF/backup/restore/audit operations for Playwright & manual UAT
```

**Portability rule:** No file in `src/ports/` or `src/vault/` may import `dexie`, `libsodium-wrappers-sumo`, `window`, `document`, `navigator`, or `indexedDB`.

---

## 2. Cryptographic & Storage Design

### 2.1 Key Hierarchy
1. **Vault Encryption Key (`VEK`):** 32-byte cryptographically random key generated on vault creation. Never persisted in plaintext. Zeroised in memory (`memzero`) on `lock()` or `dispose()`.
2. **Passphrase Wrapper:**
   - Derives 32-byte `passphraseSeed` via Argon2id (`crypto_pwhash`, `ALG_ARGON2ID13`) with unique 16-byte random salt and device-calibrated parameters (`>= 19 MiB, ops >= 2`, default desktop `64 MiB, ops = 3`).
   - Domain-separates via keyed/context BLAKE2b-256 into:
     - `passphraseWrapKey`: wraps `VEK` using `XChaCha20-Poly1305-IETF` with unique 24-byte nonce and AAD `mrbuck:wrap:v1|${vaultId}|passphrase|${wrapperId}`.
     - `backupPassphraseKeypair` (X25519 via `crypto_box_seed_keypair`): private key is immediately zeroised; only the 32-byte `backupPassphrasePublicKey` is stored in vault metadata.
3. **Recovery Key Wrapper:**
   - Generates 32-byte random `recoveryKey` formatted as checksummed Crockford Base32 (`XXXX-XXXX-...`) for human transcription and confirmed during setup. Never persisted.
   - Domain-separates via BLAKE2b-256 into:
     - `recoveryWrapKey`: wraps `VEK` with `XChaCha20-Poly1305-IETF` + AAD `mrbuck:wrap:v1|${vaultId}|recovery|${wrapperId}`.
     - `backupRecoveryKeypair` (X25519): private key immediately zeroised; only `backupRecoveryPublicKey` is stored in vault metadata.
4. **Optional WebAuthn PRF Wrapper:**
   - Enrolled only after explicit capability detection + authenticator verification (`prf.enabled === true` and 32-byte PRF evaluation output).
   - Derives 32-byte wrapping key from PRF output + random 32-byte wrapper salt via HKDF-SHA256 (`info = "mrbuck:webauthn-prf-wrap:v1"`), wrapping `VEK` via `XChaCha20-Poly1305-IETF` + AAD `mrbuck:wrap:v1|${vaultId}|webauthn-prf|${wrapperId}`.
   - Removing or failing biometric unlock never affects passphrase or recovery unlock.

### 2.2 Record Encryption & Storage Layout
- Every record across collections (`transaction`, `rule`, `preference`, `balance`, `settings`) is encrypted individually with `VEK` using `XChaCha20-Poly1305-IETF`, a fresh 24-byte random nonce, and canonical AAD:
  `mrbuck:rec:v1|${vaultId}|${collection}|${recordId}|${schemaVersion}|${recordVersion}`.
- IndexedDB stores ONLY opaque IDs, collection enum, numeric version, ISO timestamp, nonce, and ciphertext. No financial values, merchant names, category names, or amounts appear in keys, indexes, URLs, caches, or logs.
- `deviceLocal` table stores local `deviceId` and any paired-peer trust metadata completely separate from `records` and `vaultMeta`.

### 2.3 Versioned Streaming Encrypted Backup (`MRBKBAK1`)
- Binary layout:
  `[8-byte magic "MRBKBAK1"][uint32BE headerLen][UTF-8 JSON BackupOuterHeader][length-prefixed secretstream frames]`
- `BackupOuterHeader` contains **only** non-financial envelope metadata: `formatVersion`, `backupId`, `vaultId`, `schemaVersion`, `createdAt`, `chunkSize`, `streamHeaderB64`, and sealed `backupKey` wrappers (`passphrase` + `recovery`) using ephemeral X25519 + BLAKE2b KDF + `XChaCha20-Poly1305-IETF` with outer header metadata bound as AAD.
- Encrypted payload streamed via `crypto_secretstream_xchacha20poly1305` (64 KiB plaintext chunks, header digest bound as chunk AAD, `TAG_FINAL` on final chunk, zero trailing bytes allowed).
- Inside the encrypted stream:
  - `manifest`: `totalRecords`, `countsByCollection`, `contentDigestHex` (BLAKE2b-256 of canonical records), `schemaVersion`, `exportedAt`, `pairingCredentialsIncluded: false`.
  - `recoveryKeyMetadata`: encrypted `recovery` wrapper for `VEK` + `backupRecoveryPublicKey` so recovery keys remain valid after passphrase-based restore.
  - `records`: all encrypted/decrypted vault records across `transaction`, `rule`, `preference`, `balance`, `settings` (explicitly excluding `deviceLocal` and any pairing identities).
- **Two-phase staged restore:**
  1. `stageBackupRestore(backupBytes, credential)` decrypts and validates header, stream `TAG_FINAL`, zero trailing bytes, record counts, content digest, record schemas, and absence of pairing credentials entirely in memory — returning a `StagedRestore` object with a `RestorePreview` (incoming counts vs current vault counts, warning/confirmation that zero pairing identities will be activated). Any error rejects without touching live storage.
  2. `commitStagedRestore(staged, options)` commits the new encrypted vault and records in **one atomic storage transaction**, minting a fresh local `deviceId` with `pairedDevices: []` and zeroising transient keys. If `QuotaExceededError` or any failure occurs, IndexedDB rolls back the entire transaction and the prior vault remains untouched.

---

## 3. Execution Order & Independently Verifiable Tasks

| Task | Scope | Verification Gate |
|---|---|---|
| **02-01** | Install locked Phase 2 dependencies (`libsodium-wrappers-sumo`, `dexie`, `vitest`, `vite`, `fake-indexeddb`, `playwright-core`), configure root `tsconfig.json`, `vitest.config.ts`, `vite.harness.config.ts`, and `package.json` scripts while keeping `experiments/phase1/` isolated. | `npm run check`, `npm run test:phase1`, `npm audit` |
| **02-02** | Implement portable ports (`src/ports/*`) and `LibsodiumCryptoEngine` (`src/adapters/crypto/libsodium-crypto.ts`), recovery key format (`src/vault/recovery-key.ts`), and Argon2id calibration/policy (`src/vault/kdf-policy.ts`). | Unit tests for AEAD, AAD tampering, X25519 seal/unseal, secretstream truncation/tampering, recovery key checksum/normalisation, Argon2id bounds & OOM fallback |
| **02-03** | Implement storage adapters (`MemoryVaultStorage`, `DexieVaultStorage` with `QuotaExceededError` normalisation), reminders (`src/vault/reminders.ts`), recovery guidance (`src/vault/guidance.ts`), and streaming backup codec (`src/vault/backup-format.ts`). | Unit/integration tests with `fake-indexeddb` covering atomic rollback, quota failure, reminder schedules, and key-without-copy guidance |
| **02-04** | Implement `VaultService` (`src/vault/vault-service.ts`), `WebAuthnPrfAdapter` (`src/adapters/biometric/webauthn-prf-adapter.ts`), and `BrowserClock` (`src/adapters/runtime/browser-clock.ts`). | Full Vitest suite: setup, lock/inactivity timeout, key zeroisation, passphrase/recovery/PRF unlock + fallback, 10,000-row export + clean-device restore across both recovery routes, adversarial matrix (wrong credentials, truncation, corruption, quota failure, interrupted write, pairing non-activation) |
| **02-05** | Build minimal Phase 2 browser verification harness (`src/test-harness/`) and Playwright real-Chrome E2E suite (`tests/browser/phase2.browser.test.ts`). | Real headless Chrome E2E: zero plaintext financial canaries in IndexedDB, `localStorage`, `sessionStorage`, Cache Storage, URLs, console, and network after lock + reload/restart; CDP WebAuthn PRF present (`hasPrf: true`) & absent (`hasPrf: false`) + passphrase fallback; 10,000-row browser restore; quota/corruption non-mutation |
| **02-06** | Independent code, architecture, security/privacy, and test-coverage review; resolve findings; update `AGENTS.md` folder map, `.planning/STATE.md`, `02-VERIFICATION.md`, `02-REVIEW.md`, and `02-UAT.md`. | Full `npm run check`, `npm test`, `npm run test:browser`, `npm run test:phase1`, `npm audit`, clean `git status` |

---

## 4. Security & Privacy Threat Assessment

| Threat | Mitigation | Verification |
|---|---|---|
| Plaintext financial leakage in locked storage, caches, URLs, or logs | Encrypt all record bodies & personal settings with AEAD; opaque IndexedDB keys; zero financial data in backup outer header; never log keys/passphrases/payloads; zeroise keys and clear projections on lock. | Canary sweep over raw IndexedDB, `localStorage`, `sessionStorage`, Cache Storage, URLs, console, and CDP network events after restart. |
| Weak passphrase brute-force or Argon2id WASM OOM DoS | Device-tested Argon2id with OWASP floor (`>= 19 MiB, ops >= 2`) and strict anti-DoS ceiling (`<= 256 MiB, ops <= 10`) on incoming backups. | Unit tests verifying floor/ceiling rejection and OOM fallback tiering. |
| Tampered, truncated, reordered, or trailing-garbage backup overwriting live vault | `secretstream` + AAD-bound outer header + per-chunk index AAD + `TAG_FINAL` + exact EOF check + manifest count & BLAKE2b content digest validated in memory before any live write. | Adversarial tests flipping header/wrapper/chunk bytes, truncating at multiple offsets, appending trailing bytes, tampering counts — asserting live vault unchanged. |
| Record swap / collection spoofing / version rollback inside IndexedDB | AEAD AAD binds `vaultId`, `collection`, `recordId`, `schemaVersion`, and `recordVersion` to every record ciphertext. | Negative test moving ciphertext to another record ID/collection or modifying version fails AEAD decryption. |
| Biometric bypass without cryptographic secret | WebAuthn PRF output (32 bytes) is run through HKDF-SHA256 to unwrap `VEK`; a mock boolean success without matching PRF bytes cannot decrypt. | Unit + CDP tests with wrong/missing PRF output fail unwrapping and fall back cleanly to passphrase. |
| Interrupted write or `QuotaExceededError` leaving half-written vault | Single atomic Dexie `rw` transaction for multi-record writes and restore commit; normalise `AbortError` -> `QuotaExceededError`. | Fault-injection tests aborting mid-commit and simulating `QuotaExceededError`, asserting existing vault unchanged. |
| Old device pairing credentials silently activated on restored device | `deviceLocal` store excluded from backup export; staging strips/rejects any pairing records; restore mints a fresh `deviceId` with zero paired peers. | 10,000-row restore test starting from a source vault with active paired peers asserts `activePairingIdentities === 0` and `restoredDeviceId !== sourceDeviceId`. |
| User believing recovery key alone restores erased data | `diagnoseRecoveryState` explicitly checks for surviving ciphertext/backup and returns clear non-destructive guidance when none exists. | Automated test verifying recovery key without surviving copy returns clear guidance. |

---

## 5. Risks & Rollback Plan

- **Risks:**
  1. `libsodium-wrappers-sumo` ESM/Vite resolution quirk — mitigated by verifying both Node (Vitest) and Vite browser bundle in Task `02-01`/`02-05`.
  2. Real physical Touch ID / Face ID WebAuthn PRF on macOS Safari / iPhone cannot be replaced solely by CDP virtual authenticator — CDP gives full automated Chromium coverage, and we will provide concise physical-device Safari/Chrome verification steps if physical biometric confirmation is desired before closing Phase 2.
  3. 10,000-row bulk IndexedDB encryption/decryption latency — mitigated by benchmarking both in Node and real Chrome and reporting exact measured numbers without fabricating targets.
- **Rollback:** All Phase 2 work lives on dedicated branch `phase-2-encrypted-storage` in new directories (`src/`, `tests/`, `.planning/phases/02-encrypted-storage/`) with `experiments/phase1/` untouched. Any task can be reverted cleanly via atomic Git commits without impacting Phase 1 or `main`.
