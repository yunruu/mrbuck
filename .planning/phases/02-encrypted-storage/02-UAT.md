# Phase 2: Encrypted Storage — Optional Physical Device UAT Runbook

Automated real-Chrome verification (`npm run test:browser`) already validates IndexedDB encryption, reload/restart canary sweeps, inactivity timeout, 10,000-row clean-device recovery, and Chromium CDP WebAuthn PRF (`hasPrf: true` & `hasPrf: false`).

Use this 2-minute runbook if you want **physical-device hardware Touch ID / Face ID confirmation** on your Mac Safari / Mac Chrome (synthetic test data only — never enter real financial information).

## Step-by-Step Local Verification

1. Start the local Phase 2 verification harness:
   ```bash
   npm run harness:phase2
   ```
2. Open `http://localhost:4173` in **Mac Safari** (or **Mac Chrome**) on a device with Touch ID / platform passkey enabled.
3. Click **Check Biometric Capability** and confirm `available: true` and `prfSupported: true` (or clear passphrase fallback guidance if unavailable).
4. Click **Setup Vault** (uses synthetic passphrase `mrbuck-synthetic-passphrase`), note the generated recovery key in the text box, and confirm `kdfParams.memLimitBytes >= 19922944`.
5. Click **Enroll Biometric (WebAuthn PRF)** and approve the Touch ID prompt. Confirm `enrolled: true`.
6. Click **Seed Synthetic Canary Record**, then click **Lock Vault**.
7. Reload the browser tab (`Cmd+R`), open DevTools → Application/Storage → IndexedDB (`mrbuck-phase2-harness-v1`) and verify `Kopi stall`, `DBS Multiplier 8821`, and `SGD-CANARY-9918` do **not** appear anywhere in plaintext.
8. Click **Unlock (Biometric PRF)** and approve Touch ID. Confirm `unlocked: true`.
9. Click **Lock Vault**, then click **Unlock (Passphrase)** to verify passphrase fallback still works.
10. Click **Reset Local Vault DB**, then click **Diagnose Key Without Copy** (with the saved recovery key still in the input) and confirm `status: "KEY_WITHOUT_SURVIVING_COPY"` with clear guidance explaining a recovery key alone cannot restore missing records.
11. Stop the local Vite server (`Ctrl+C`).

## Physical UAT Status

| Check | Device / Browser | Status | Notes |
|---|---|---|---|
| Physical Touch ID WebAuthn PRF + Safari IndexedDB | Mac Safari / Chrome | Optional / Not yet run | Covered automatically via Chrome CDP `hasPrf: true` & `hasPrf: false`; run above steps anytime to collect physical Touch ID attestation. |
| Mobile Argon2id & WebAuthn PRF | iPhone 17 & midrange Android | Postponed (tracked with Phase 1 Tests 4–5) | Revisit before Phase 6 / release. |
