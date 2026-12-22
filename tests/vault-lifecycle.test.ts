import 'fake-indexeddb/auto'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import {
  DexieVaultStorage,
  LibsodiumCryptoEngine,
  VaultError,
  VaultService,
  formatBiometricFallbackGuidance,
} from '../src/index.ts'
import {
  FakeClock,
  MockBiometricPrfPort,
  SYNTHETIC_FINANCIAL_CANARIES,
  TEST_FAST_KDF_PARAMS,
  findCanariesInSnapshot,
} from './helpers/fixtures.ts'

describe('Phase 2 vault lifecycle, Dexie IndexedDB storage, inactivity lock, biometric PRF, reminders & guidance', () => {
  let crypto: LibsodiumCryptoEngine
  const storagesToClean: DexieVaultStorage[] = []

  beforeAll(async () => {
    crypto = new LibsodiumCryptoEngine()
    await crypto.init()
  })

  afterEach(async () => {
    while (storagesToClean.length > 0) {
      const s = storagesToClean.pop()
      if (s) {
        await s.deleteDatabase()
        await s.close()
      }
    }
  })

  function createVault(options?: {
    readonly dbName?: string
    readonly clock?: FakeClock
    readonly biometric?: MockBiometricPrfPort
    readonly useProductionKdf?: boolean
  }) {
    const dbName = options?.dbName ?? `mrbuck-test-${Math.random().toString(36).slice(2)}`
    const storage = new DexieVaultStorage(dbName)
    storagesToClean.push(storage)
    const clock = options?.clock ?? new FakeClock()
    const biometric = options?.biometric ?? new MockBiometricPrfPort()
    const vault = new VaultService({
      crypto,
      storage,
      clock,
      biometric,
      ...(options?.useProductionKdf
        ? {}
        : {
            kdfParamsOverride: TEST_FAST_KDF_PARAMS,
            kdfPolicy: { allowTestFloor: true },
          }),
    })
    return { vault, storage, clock, biometric, dbName }
  }

  it('requires security setup before any record read/write and blocks access when locked', async () => {
    const { vault } = createVault()
    expect(await vault.isInitialized()).toBe(false)
    expect(vault.isUnlocked()).toBe(false)

    await expect(vault.putRecord('transaction', 'tx-1', { amountMinor: -500 })).rejects.toMatchObject({
      code: 'VAULT_LOCKED',
    })
    await expect(vault.listRecords()).rejects.toMatchObject({ code: 'VAULT_LOCKED' })
    await expect(vault.unlockWithPassphrase('some-passphrase')).rejects.toMatchObject({
      code: 'VAULT_NOT_INITIALIZED',
    })

    // Rejects short passphrase during setup
    await expect(vault.setupVault({ passphrase: 'short' })).rejects.toMatchObject({
      code: 'INVALID_PASSPHRASE',
    })
  })

  it('encrypts all records & personal settings with zero plaintext synthetic financial markers in locked storage', async () => {
    const { vault, storage } = createVault({ useProductionKdf: true })
    const setup = await vault.setupVault({
      passphrase: 'correct-horse-battery-staple',
      inactivityTimeoutMs: 60_000,
    })
    expect(setup.kdfParams.memLimitBytes).toBeGreaterThanOrEqual(19 * 1024 * 1024)

    await vault.putRecordsBatch([
      {
        collection: 'transaction',
        id: 'tx-canary-1',
        payload: {
          account: 'DBS Multiplier 8821',
          merchant: 'Kopi stall',
          amountMinor: -450,
          currency: 'SGD',
          note: 'SGD-CANARY-9918',
        },
      },
      {
        collection: 'rule',
        id: 'rule-canary-1',
        payload: {
          pattern: 'Salary ACME Pte Ltd',
          categoryId: 'income',
        },
      },
      {
        collection: 'preference',
        id: 'pref-canary-1',
        payload: {
          customLabel: 'Emergency Reserve 425000',
          colour: '#FFD65A',
        },
      },
      {
        collection: 'balance',
        id: 'bal-canary-1',
        payload: {
          account: 'OCBC Frank 4410',
          amountMinor: 425_000,
          currency: 'SGD',
        },
      },
    ])

    vault.lock()
    expect(vault.isUnlocked()).toBe(false)
    expect(vault.getDecryptedProjectionCacheSize()).toBe(0)

    const rawSnapshot = await storage.inspectRawSnapshot()
    expect(rawSnapshot.meta).not.toBeNull()
    expect(rawSnapshot.records.length).toBe(5) // 4 seeded + 1 encrypted settings record
    expect(findCanariesInSnapshot(rawSnapshot, SYNTHETIC_FINANCIAL_CANARIES)).toEqual([])

    // Re-unlock with passphrase and verify exact decryption
    await vault.unlockWithPassphrase('correct-horse-battery-staple')
    const tx = await vault.getRecord<{ merchant: string; amountMinor: number }>(
      'transaction',
      'tx-canary-1',
    )
    expect(tx?.payload.merchant).toBe('Kopi stall')
    expect(tx?.payload.amountMinor).toBe(-450)
  })

  it('rejects AEAD tampering if a stored ciphertext is moved to a different record ID or version', async () => {
    const { vault, storage } = createVault()
    await vault.setupVault({ passphrase: 'strong-passphrase-123' })
    await vault.putRecord('transaction', 'tx-orig', { merchant: 'Kopi stall', amountMinor: -500 })

    const origEnv = await storage.getRecord('transaction', 'tx-orig')
    expect(origEnv).not.toBeNull()

    // Tamper: copy ciphertext into a different record ID
    await storage.putRecordsAtomic([
      {
        ...origEnv!,
        id: 'tx-forged',
      },
    ])

    await expect(vault.getRecord('transaction', 'tx-forged')).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    })

    // Tamper: bump recordVersion without re-encrypting
    await storage.putRecordsAtomic([
      {
        ...origEnv!,
        recordVersion: origEnv!.recordVersion + 1,
      },
    ])
    await expect(vault.getRecord('transaction', 'tx-orig')).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    })
  })

  it('locks automatically on inactivity timeout, resets timer on touch(), clears projections, and fires lock hooks', async () => {
    const clock = new FakeClock()
    const { vault } = createVault({ clock })
    await vault.setupVault({
      passphrase: 'strong-passphrase-123',
      inactivityTimeoutMs: 30_000,
    })

    await vault.putRecord('transaction', 'tx-1', { merchant: 'Hawker Chicken Rice', amountMinor: -600 })
    expect(vault.getDecryptedProjectionCacheSize()).toBeGreaterThan(0)

    let lockCallbacks = 0
    vault.onLock(() => {
      lockCallbacks += 1
    })

    // Advance 20s and touch() -> still unlocked
    clock.advance(20_000)
    expect(vault.isUnlocked()).toBe(true)
    vault.touch()

    // Advance another 20s -> still unlocked because timer reset
    clock.advance(20_000)
    expect(vault.isUnlocked()).toBe(true)

    // Advance remaining 10s -> auto-locks, clears projections, invokes lock hooks
    clock.advance(10_000)
    expect(vault.isUnlocked()).toBe(false)
    expect(vault.getDecryptedProjectionCacheSize()).toBe(0)
    expect(lockCallbacks).toBe(1)

    await expect(vault.getRecord('transaction', 'tx-1')).rejects.toMatchObject({
      code: 'VAULT_LOCKED',
    })
  })

  it('supports biometric WebAuthn PRF present, biometric absent, wrong PRF secret rejection, and passphrase fallback', async () => {
    // Case A: Biometric capability PRESENT
    const presentBio = new MockBiometricPrfPort({ available: true, prfSupported: true })
    const { vault: vaultA } = createVault({ biometric: presentBio })
    await vaultA.setupVault({
      passphrase: 'my-fallback-passphrase',
      rpId: 'localhost',
      enableBiometricIfSupported: true,
    })
    await vaultA.putRecord('transaction', 'tx-bio', { merchant: 'MRT SimplyGo Bukit Timah', amountMinor: -220 })
    expect(await vaultA.hasBiometricWrapper()).toBe(true)

    vaultA.lock()
    await vaultA.unlockWithBiometric()
    expect(vaultA.isUnlocked()).toBe(true)
    expect((await vaultA.getRecord<{ merchant: string }>('transaction', 'tx-bio'))?.payload.merchant).toBe(
      'MRT SimplyGo Bukit Timah',
    )

    // Case B: Biometric returns wrong PRF bytes (e.g., bare prompt or mismatched key) -> CANNOT decrypt; passphrase fallback works
    vaultA.lock()
    presentBio.corruptEvaluateOutput = true
    await expect(vaultA.unlockWithBiometric()).rejects.toMatchObject({ code: 'BIOMETRIC_FAILED' })
    expect(vaultA.isUnlocked()).toBe(false)

    await vaultA.unlockWithPassphrase('my-fallback-passphrase')
    expect(vaultA.isUnlocked()).toBe(true)

    // Case C: Biometric capability ABSENT -> clean guidance + passphrase unlock works
    const absentBio = new MockBiometricPrfPort({
      available: false,
      prfSupported: false,
      reason: 'Platform authenticator unavailable',
    })
    const { vault: vaultC } = createVault({ biometric: absentBio })
    const setupC = await vaultC.setupVault({
      passphrase: 'passphrase-only-vault',
      enableBiometricIfSupported: true,
    })
    expect(setupC.biometricEnrolled).toBe(false)
    expect(await vaultC.hasBiometricWrapper()).toBe(false)
    const capC = await vaultC.getBiometricCapability()
    expect(formatBiometricFallbackGuidance(capC)).toContain('Use your passphrase to unlock')

    vaultC.lock()
    await expect(vaultC.unlockWithBiometric()).rejects.toMatchObject({ code: 'BIOMETRIC_UNAVAILABLE' })
    await vaultC.unlockWithPassphrase('passphrase-only-vault')
    expect(vaultC.isUnlocked()).toBe(true)
  })

  it('supports recovery key unlock, passphrase rotation, configurable backup reminders, and key-without-copy guidance', async () => {
    const clock = new FakeClock('2026-12-01T00:00:00.000Z')
    const { vault, dbName } = createVault({ clock })
    const setup = await vault.setupVault({
      passphrase: 'initial-passphrase-1',
      backupReminder: { enabled: true, intervalDays: 14 },
    })

    // Initially never backed up -> reminder due
    const initialStatus = await vault.getBackupReminderStatus()
    expect(initialStatus.due).toBe(true)
    expect(initialStatus.reason).toBe('never_backed_up')

    // Snooze for 3 days -> not due during snooze, due after (and inactivity auto-lock fires while idle)
    await vault.snoozeBackupReminder(3)
    expect((await vault.getBackupReminderStatus()).reason).toBe('snoozed')
    expect((await vault.getBackupReminderStatus()).due).toBe(false)
    clock.advance(4 * 24 * 60 * 60 * 1000)
    expect(vault.isUnlocked()).toBe(false)
    await vault.unlockWithPassphrase('initial-passphrase-1')
    expect((await vault.getBackupReminderStatus()).due).toBe(true)

    // Export backup -> resets reminder clock
    await vault.exportEncryptedBackup()
    const afterExport = await vault.getBackupReminderStatus()
    expect(afterExport.due).toBe(false)
    expect(afterExport.reason).toBe('up_to_date')

    // Advance 14 days -> re-unlock after idle lock -> overdue again
    clock.advance(14 * 24 * 60 * 60 * 1000)
    expect(vault.isUnlocked()).toBe(false)
    await vault.unlockWithPassphrase('initial-passphrase-1')
    const overdue = await vault.getBackupReminderStatus()
    expect(overdue.due).toBe(true)
    expect(overdue.reason).toBe('overdue')

    // Recovery key unlock + passphrase rotation
    vault.lock()
    await vault.unlockWithRecoveryKey(setup.recoveryKey)
    expect(vault.isUnlocked()).toBe(true)
    await vault.changePassphrase('rotated-passphrase-2')
    vault.lock()
    await expect(vault.unlockWithPassphrase('initial-passphrase-1')).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    })
    await vault.unlockWithPassphrase('rotated-passphrase-2')
    expect(vault.isUnlocked()).toBe(true)

    // Simulate clean device restart with NO local vault and NO backup file -> key alone gives clear guidance
    const cleanStorage = new DexieVaultStorage(`${dbName}-clean-empty`)
    storagesToClean.push(cleanStorage)
    const cleanVault = new VaultService({
      crypto,
      storage: cleanStorage,
      clock,
      kdfParamsOverride: TEST_FAST_KDF_PARAMS,
      kdfPolicy: { allowTestFloor: true },
    })
    const diag = await cleanVault.diagnoseRecovery({
      hasBackupFile: false,
      recoveryKeyInput: setup.recoveryKey,
    })
    expect(diag.status).toBe('KEY_WITHOUT_SURVIVING_COPY')
    expect(diag.recoverable).toBe(false)
    expect(diag.headline.toLowerCase()).toContain('cannot restore missing records')
    expect(diag.explanation.toLowerCase()).toContain('surviving encrypted')

    await expect(cleanVault.unlockWithRecoveryKey(setup.recoveryKey)).rejects.toMatchObject({
      code: 'RECOVERY_NO_SURVIVING_COPY',
    })
  })

  it('keeps device-local private identity encrypted, atomically rolls back inactivity timeout on quota error, removes biometric cleanly, and never mutates lastBackupAt on failed export', async () => {
    const clock = new FakeClock('2026-12-22T03:00:00.000Z')
    const bio = new MockBiometricPrfPort({ available: true, prfSupported: true })
    const { vault, storage } = createVault({ clock, biometric: bio })

    const setup = await vault.setupVault({
      passphrase: 'audit-regression-passphrase',
      inactivityTimeoutMs: 60_000,
      enableBiometricIfSupported: true,
    })
    expect(setup.biometricEnrolled).toBe(true)

    // 1. Device-local identity stores encrypted seed (never plaintext private key)
    const raw = await storage.inspectRawSnapshot()
    expect(raw.deviceLocal).not.toBeNull()
    expect('localIdentitySecretSeedB64' in (raw.deviceLocal as unknown as Record<string, unknown>)).toBe(false)
    expect(raw.deviceLocal?.encryptedIdentitySeedCiphertextB64.length).toBeGreaterThan(20)
    expect(raw.deviceLocal?.encryptedIdentitySeedNonceB64.length).toBeGreaterThan(20)

    // 2. Removing biometric unlock removes wrapper while passphrase & recovery key remain active
    await vault.removeBiometricUnlock()
    expect(await vault.hasBiometricWrapper()).toBe(false)
    vault.lock()
    await expect(vault.unlockWithBiometric()).rejects.toMatchObject({ code: 'BIOMETRIC_UNAVAILABLE' })
    await vault.unlockWithPassphrase('audit-regression-passphrase')
    expect(vault.isUnlocked()).toBe(true)

    // 3. Atomic inactivity timeout update rolls back both settings record AND vaultMeta on QuotaExceededError
    storage.setFaultHook((op) => {
      if (op === 'putRecords') {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      }
    })
    await expect(vault.updateInactivityTimeout(90_000)).rejects.toMatchObject({
      code: 'STORAGE_QUOTA_EXCEEDED',
    })
    storage.setFaultHook(null)
    expect((await storage.getVaultMeta())?.inactivityTimeoutMs).toBe(60_000)
    expect((await vault.getSecuritySettings()).inactivityTimeoutMs).toBe(60_000)

    // Successful update persists atomically
    await vault.updateInactivityTimeout(90_000)
    expect((await storage.getVaultMeta())?.inactivityTimeoutMs).toBe(90_000)
    expect((await vault.getSecuritySettings()).inactivityTimeoutMs).toBe(90_000)

    // 4. Failed backup export (invalid chunkSize) does NOT falsely mutate lastBackupAt
    expect((await vault.getSecuritySettings()).backupReminder.lastBackupAt).toBeNull()
    await expect(vault.exportEncryptedBackup({ chunkSize: 128 })).rejects.toMatchObject({
      code: 'BACKUP_CORRUPT',
    })
    expect((await vault.getSecuritySettings()).backupReminder.lastBackupAt).toBeNull()
  })
})
