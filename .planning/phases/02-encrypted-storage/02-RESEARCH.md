# Phase 2: Encrypted Storage — Technical Research

**Date:** 2026-12-22  
**Authoritative references:** `.planning/research/STACK.md`, `.planning/ARCHITECTURE.md`, npm registry metadata, official libsodium / W3C WebAuthn / OWASP / Dexie documentation.

## 1. Cryptographic Runtime (`libsodium-wrappers-sumo`)

### Evaluation
- **Package:** `libsodium-wrappers-sumo@0.8.4` (runtime dependency: `libsodium-sumo@0.8.4`)
- **License:** ISC (permissive, compatible with commercial and open-source distribution)
- **Built-in TypeScript types:** Ships `dist/modules-sumo/libsodium-wrappers.d.ts` (do **not** install `@types/libsodium-wrappers-sumo`, which causes duplicate/conflicting declarations).
- **Unpacked size:** `libsodium-wrappers-sumo` ~554 KB + `libsodium-sumo` ~1.62 MB unpacked (WASM + JS glue).
- **Why `sumo` instead of standard `libsodium-wrappers`:** Standard `libsodium-wrappers` omits `crypto_pwhash` (Argon2id). The `sumo` build provides the complete audited C library compiled to WASM:
  - `crypto_pwhash` (`ALG_ARGON2ID13`) for memory-hard passphrase key derivation.
  - `crypto_aead_xchacha20poly1305_ietf_encrypt/decrypt` (256-bit key, 192-bit random nonce, Poly1305 MAC with AAD) for record encryption and key wrapping. 192-bit nonces eliminate practical random-nonce collision risk across high-volume local writes without requiring persisted nonce counters.
  - `crypto_secretstream_xchacha20poly1305_*` for chunked authenticated streaming backup encryption with `TAG_MESSAGE` / `TAG_FINAL` and automatic rekeying.
  - `crypto_box_keypair`, `crypto_box_seed_keypair`, `crypto_scalarmult`, and `crypto_generichash` (BLAKE2b) for sealed asymmetric key wrapping of backup keys without storing raw passphrases or recovery keys.
  - `memzero` for explicit best-effort scrubbing of key buffers on lock/dispose.
- **Vite / ESM integration caveat:** `libsodium-wrappers-sumo@0.8.4` links relative ESM entry points to `libsodium-sumo`. Configure `optimizeDeps.exclude: ['libsodium-wrappers-sumo', 'libsodium-sumo']` in Vite where needed, and always `await sodium.ready` once before use.
- **Alternative considered:** `@noble/hashes` + WebCrypto AES-GCM. Rejected as primary because:
  1. `.planning/research/STACK.md` selects maintained libsodium bindings specifically for Argon2id + AEAD + `secretstream`.
  2. AES-GCM uses 96-bit nonces (unsafe under random generation at high volume without persistent monotonic nonce tracking across crash/restore).
  3. WebCrypto has no native Argon2id or streaming authenticated encryption (`secretstream`).
  4. Isolating `libsodium` behind `src/ports/crypto.ts` (`CryptoEngine`) preserves clean native portability (Swift/Kotlin libsodium or platform equivalents).

### Argon2id Parameter Selection & WASM Safety
- **OWASP Password Storage Cheat Sheet minimum for Argon2id:** `m = 19,456 KiB` (~19 MiB), `t = 2` iterations, `p = 1` parallelism (alternative equivalent: `m = 46 MiB, t = 1`).
- **Browser WASM constraint:** Libsodium's `MEMLIMIT_SENSITIVE` (512 MiB–1 GiB) and even `MEMLIMIT_MODERATE` (256 MiB) can trigger WebAssembly OOM errors on mobile Safari/Android tabs.
- **Adopted device-tested policy (`src/vault/kdf-policy.ts`):**
  - Calibration tries descending tiers on the current device:
    1. `64 MiB` (`67,108,864` bytes), `ops = 3` (strong desktop/modern device default)
    2. `32 MiB` (`33,554,432` bytes), `ops = 3` (midrange fallback)
    3. `19 MiB` (`19,922,944` bytes), `ops = 2` (OWASP minimum floor)
  - Selects the strongest tier that succeeds without WASM allocation error and finishes within a target UX budget (e.g. `<= 750 ms` on desktop/mobile), never dropping below the OWASP minimum (`19 MiB, ops >= 2`) in production.
  - Enforces strict **DoS/OOM upper bounds** (`memLimit <= 256 MiB`, `opsLimit <= 10`) when parsing untrusted backup headers so a hostile backup cannot force a multi-gigabyte WASM allocation.

## 2. Optional Biometric Unlock (WebAuthn PRF Extension)

### Evaluation
- **Specification:** W3C WebAuthn Level 3 `prf` extension (`extensions.prf.eval.first`).
- **Browser & OS support (verified):**
  - Chrome / Edge: supported since v116 (desktop & Android Chrome 130+).
  - Safari: supported for platform passkeys (Touch ID / Face ID / iCloud Keychain) since Safari 18 (macOS Sequoia / iOS 18).
  - Firefox: supported since v139 (with OS-dependent caveats on older macOS).
- **Security invariant:** A biometric prompt alone **cannot** decrypt vault data. The WebAuthn PRF extension produces a deterministic 32-byte authenticator-bound secret for a stored credential ID and per-vault salt. That raw PRF output is treated as Input Keying Material (IKM) and passed through WebCrypto **HKDF-SHA256** (with random per-wrapper salt and domain-separation `info` string) to derive a 256-bit wrapping key that unwraps the Vault Encryption Key (`VEK`) via XChaCha20-Poly1305 AEAD.
- **Fallback & resilience:**
  - Capability detection verifies secure context (`window.isSecureContext`), `PublicKeyCredential`, and `isUserVerifyingPlatformAuthenticatorAvailable()`.
  - Enrollment requests `userVerification: 'required'` and `extensions: { prf: { eval: { first: salt } } }`, checking both `prf.enabled` and actual PRF output availability (falling back to a one-time verification `get()` if the authenticator only evaluates PRF on `get()`).
  - If PRF is unsupported, cancelled, or deleted from the OS keychain, the user always falls back seamlessly to passphrase (or recovery key) unlock.
- **Automated browser testing:** Chromium's Chrome DevTools Protocol (`WebAuthn.enable` + `WebAuthn.addVirtualAuthenticator`) supports `hasPrf: true` (biometric capability present) and `hasPrf: false` (biometric capability absent), enabling deterministic real-browser E2E testing in Playwright without mocking `navigator.credentials`.

## 3. Atomic Encrypted Storage (`dexie@4.4.7` over IndexedDB)

### Evaluation
- **Package:** `dexie@4.4.7`
- **License:** Apache-2.0 (core library; Dexie Cloud is **not** used).
- **Dependencies:** Zero runtime dependencies; built-in TypeScript declarations (`dist/dexie.d.ts`).
- **Atomicity:** Native IndexedDB `readwrite` transactions are all-or-nothing. Dexie automatically aborts and rolls back a `db.transaction('rw', ...)` block if any operation throws or rejects, guaranteeing zero partial writes on interrupted commits or mid-batch failures.
- **`QuotaExceededError` handling:** Across browsers, quota exhaustion may surface directly as `QuotaExceededError` or wrapped inside `AbortError` (`error.inner?.name === 'QuotaExceededError'`). The Dexie adapter explicitly normalises both forms into a typed `VaultQuotaExceededError`, preserving the prior database state via automatic transaction rollback.
- **Plaintext-leak prevention:**
  - Encrypted fields are stored as `Uint8Array` ciphertexts + nonces; **no** financial strings, amounts, category names, merchant names, or account names appear in IndexedDB object store names, key paths, or indexes.
  - Record primary keys are `[collection, id]` where `collection` is a fixed enum (`transaction | rule | preference | balance | settings`) and `id` is an opaque identifier.
  - Device-local identity and pairing trust live in a separate `deviceLocal` store that is excluded from backup export and untouched/reset on clean-device restore.

## 4. Build & Verification Tooling

| Package | Version | License | Role |
|---|---|---|---|
| `vitest` | `5.1.2` | MIT | Fast TypeScript unit, integration, adversarial, and 10k-row benchmark suite |
| `vite` | `8.4.5` | MIT | Local dev server and production bundle verification for `src/` and Phase 2 harness |
| `fake-indexeddb` | `6.2.9` | Apache-2.0 | Standards-compliant IndexedDB engine for deterministic Node/Vitest Dexie tests |
| `playwright-core` | `1.66.1` | Apache-2.0 | Drives local Google Chrome (`/Applications/Google Chrome.app`) for real-browser IndexedDB, Cache Storage, CDP WebAuthn PRF (`hasPrf: true/false`), network/console canary checks, and reload/restart verification without extra browser binary downloads |

## 5. Portability & Trade-Off Summary

- **Trade-off 1 (`libsodium-wrappers-sumo` bundle size vs security):** ~1.6 MB unpacked WASM/JS is non-trivial for initial download, but tiny compared to the Phase 1 ~570 MB AI model and eliminates custom crypto glue. Lazy/chunked loading keeps future UI startup fast.
- **Trade-off 2 (In-memory staging vs IndexedDB staging table for restore):** A 10,000-row synthetic vault serialises to ~2.5–4 MB. Staging validation in memory (bounded by a strict 64 MiB uncompressed limit) avoids mutating IndexedDB at all until the user confirms `commitRestore()`, and committing inside a single atomic IndexedDB `rw` transaction guarantees all-or-nothing replacement.
- **Trade-off 3 (Asymmetric public-key wrapping for backups):** Deriving deterministic X25519 keypairs from the Argon2id passphrase seed and recovery key seed, and storing only their **public keys** in vault metadata, enables exporting dual-recoverable backups (passphrase AND recovery key) at any time while unlocked (including after WebAuthn PRF unlock) without ever storing the raw passphrase or raw recovery key.
- **Portability:** Zero browser globals exist under `src/ports/` or `src/vault/`. Replacing `DexieVaultStorage`, `LibsodiumCryptoEngine`, `WebAuthnPrfAdapter`, and `BrowserClock` with native implementations requires zero changes to `src/vault/`.
