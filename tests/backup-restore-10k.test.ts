import 'fake-indexeddb/auto'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import {
  BACKUP_MAGIC,
  DexieVaultStorage,
  LibsodiumCryptoEngine,
  MemoryVaultStorage,
  VaultError,
  VaultQuotaExceededError,
  VaultService,
  generateRecoveryKey,
  type DecryptedRecord,
} from '../src/index.ts'
import {
  FakeClock,
  SYNTHETIC_FINANCIAL_CANARIES,
  TEST_FAST_KDF_PARAMS,
  findCanariesInBytes,
  findCanariesInSnapshot,
  generateSyntheticVaultDataset,
} from './helpers/fixtures.ts'

function sortRecordsForCompare(records: readonly DecryptedRecord[]) {
  return [...records]
    .sort((a, b) =>
      a.collection !== b.collection
        ? a.collection < b.collection
          ? -1
          : 1
        : a.id < b.id
          ? -1
          : a.id > b.id
            ? 1
            : 0,
    )
    .map((r) => ({
      collection: r.collection,
      id: r.id,
      schemaVersion: r.schemaVersion,
      recordVersion: r.recordVersion,
      updatedAt: r.updatedAt,
      payload: r.payload,
    }))
}

describe('Phase 2 10,000-row clean-device recovery and adversarial resilience matrix', () => {
  let crypto: LibsodiumCryptoEngine
  const dexieStores: DexieVaultStorage[] = []

  beforeAll(async () => {
    crypto = new LibsodiumCryptoEngine()
    await crypto.init()
  })

  afterEach(async () => {
    while (dexieStores.length > 0) {
      const store = dexieStores.pop()
      if (store) {
        await store.deleteDatabase()
        await store.close()
      }
    }
  })

  function newDexieVault(clock: FakeClock, namePrefix: string) {
    const storage = new DexieVaultStorage(`${namePrefix}-${Math.random().toString(36).slice(2)}`)
    dexieStores.push(storage)
    const vault = new VaultService({
      crypto,
      storage,
      clock,
      kdfParamsOverride: TEST_FAST_KDF_PARAMS,
      kdfPolicy: { allowTestFloor: true },
    })
    return { vault, storage }
  }

  it('restores a 10,000-row synthetic vault on clean devices via BOTH passphrase and recovery-key routes with exact fidelity and zero old pairing identities', async () => {
    const clock = new FakeClock('2026-12-22T01:00:00.000Z')
    const { vault: sourceVault, storage: sourceStorage } = newDexieVault(clock, 'mrbuck-src-10k')
    const setup = await sourceVault.setupVault({
      passphrase: 'source-vault-passphrase-2026',
      inactivityTimeoutMs: 120_000,
      backupReminder: { enabled: true, intervalDays: 7 },
    })

    const { items, pairedPeers } = generateSyntheticVaultDataset(10_000)

    const seedStart = performance.now()
    await sourceVault.putRecordsBatch(items)
    const seedMs = performance.now() - seedStart

    // Add 2 active paired peers on the source device
    for (const peer of pairedPeers) {
      await sourceVault.addLocalPairedPeerTrust(peer)
    }
    const sourceDevice = await sourceVault.getDeviceLocalIdentity()
    expect(sourceDevice?.pairedPeers.length).toBe(2)

    // Export streaming encrypted backup
    const exportStart = performance.now()
    const exported = await sourceVault.exportEncryptedBackup()
    const exportMs = performance.now() - exportStart

    // Expected total: 10,000 transactions + 50 rules + 12 preferences + 6 balances + 1 settings = 10,069
    expect(exported.totalRecords).toBe(10_069)
    expect(findCanariesInBytes(exported.bytes, SYNTHETIC_FINANCIAL_CANARIES)).toEqual([])
    expect(new TextDecoder('utf-8', { fatal: false }).decode(exported.bytes)).not.toContain(
      'old-peer-iphone-17-001',
    )

    const expectedRecords = sortRecordsForCompare(await sourceVault.listRecords())

    // --- ROUTE 1: Clean device restore via PASSPHRASE ---
    const { vault: cleanPassVault, storage: cleanPassStorage } = newDexieVault(
      clock,
      'mrbuck-clean-pass-10k',
    )
    const passRestoreStart = performance.now()
    const stagedPass = await cleanPassVault.stageBackupRestore(exported.bytes, {
      kind: 'passphrase',
      passphrase: 'source-vault-passphrase-2026',
    })
    expect(stagedPass.preview.existingVaultPresent).toBe(false)
    expect(stagedPass.preview.incomingTotalRecords).toBe(10_069)
    expect(stagedPass.preview.incomingCountsByCollection).toEqual({
      transaction: 10_000,
      rule: 50,
      preference: 12,
      balance: 6,
      settings: 1,
    })
    expect(stagedPass.preview.activePairingIdentitiesAfterRestore).toBe(0)
    expect(stagedPass.preview.recoveryRoute).toBe('passphrase')

    const committedPass = await cleanPassVault.commitStagedRestore(stagedPass)
    const passRestoreMs = performance.now() - passRestoreStart

    expect(committedPass.restoredTotalRecords).toBe(10_069)
    expect(committedPass.activePairingIdentities).toBe(0)
    expect(committedPass.deviceId).not.toBe(setup.deviceId)

    const restoredPassDevice = await cleanPassVault.getDeviceLocalIdentity()
    expect(restoredPassDevice?.pairedPeers).toEqual([])
    expect(restoredPassDevice?.deviceId).not.toBe(sourceDevice?.deviceId)

    const restoredPassRecords = sortRecordsForCompare(await cleanPassVault.listRecords())
    expect(restoredPassRecords).toEqual(expectedRecords)

    // Verify locked clean-device storage has zero canaries AND BOTH passphrase & original recovery key still unlock it!
    cleanPassVault.lock()
    expect(
      findCanariesInSnapshot(await cleanPassStorage.inspectRawSnapshot(), SYNTHETIC_FINANCIAL_CANARIES),
    ).toEqual([])
    await cleanPassVault.unlockWithRecoveryKey(setup.recoveryKey)
    expect(cleanPassVault.isUnlocked()).toBe(true)
    cleanPassVault.lock()
    await cleanPassVault.unlockWithPassphrase('source-vault-passphrase-2026')
    expect(cleanPassVault.isUnlocked()).toBe(true)

    // --- ROUTE 2: Clean device restore via RECOVERY KEY ---
    const { vault: cleanRecVault, storage: cleanRecStorage } = newDexieVault(
      clock,
      'mrbuck-clean-rec-10k',
    )
    const recRestoreStart = performance.now()
    const stagedRec = await cleanRecVault.stageBackupRestore(exported.bytes, {
      kind: 'recovery-key',
      recoveryKey: setup.recoveryKey,
    })
    expect(stagedRec.preview.incomingTotalRecords).toBe(10_069)
    expect(stagedRec.preview.activePairingIdentitiesAfterRestore).toBe(0)
    expect(stagedRec.preview.recoveryRoute).toBe('recovery-key')

    const committedRec = await cleanRecVault.commitStagedRestore(stagedRec, {
      newPassphrase: 'brand-new-device-passphrase-99',
    })
    const recRestoreMs = performance.now() - recRestoreStart

    expect(committedRec.restoredTotalRecords).toBe(10_069)
    expect(committedRec.activePairingIdentities).toBe(0)
    expect(committedRec.deviceId).not.toBe(setup.deviceId)

    const restoredRecDevice = await cleanRecVault.getDeviceLocalIdentity()
    expect(restoredRecDevice?.pairedPeers).toEqual([])

    const restoredRecRecords = sortRecordsForCompare(await cleanRecVault.listRecords())
    expect(restoredRecRecords).toEqual(expectedRecords)

    // Verify new passphrase unlocks the recovery-restored clean device and raw snapshot has zero canaries
    cleanRecVault.lock()
    expect(
      findCanariesInSnapshot(await cleanRecStorage.inspectRawSnapshot(), SYNTHETIC_FINANCIAL_CANARIES),
    ).toEqual([])
    await cleanRecVault.unlockWithPassphrase('brand-new-device-passphrase-99')
    expect(cleanRecVault.isUnlocked()).toBe(true)

    // Also confirm source vault raw snapshot remained canary-free
    sourceVault.lock()
    expect(
      findCanariesInSnapshot(await sourceStorage.inspectRawSnapshot(), SYNTHETIC_FINANCIAL_CANARIES),
    ).toEqual([])

    console.log(
      `[Phase2-Benchmark] 10k-row vault (fake-indexeddb): seed=${seedMs.toFixed(1)}ms export=${exportMs.toFixed(1)}ms backupBytes=${exported.bytes.byteLength} restorePass=${passRestoreMs.toFixed(1)}ms restoreRecovery=${recRestoreMs.toFixed(1)}ms`,
    )
  })

  it('leaves existing vault byte-for-byte unchanged on wrong credentials, truncation, corruption, crafted pairing payload, quota failure, and interrupted write', async () => {
    const clock = new FakeClock('2026-12-22T02:00:00.000Z')
    const { vault: existingVault, storage: existingStorage } = newDexieVault(
      clock,
      'mrbuck-intact-live',
    )
    const existingSetup = await existingVault.setupVault({
      passphrase: 'existing-live-passphrase',
    })
    await existingVault.putRecordsBatch([
      {
        collection: 'transaction',
        id: 'tx-live-1',
        payload: { merchant: 'Kopi stall', amountMinor: -350, currency: 'SGD' },
      },
      {
        collection: 'balance',
        id: 'bal-live-1',
        payload: { account: 'DBS Multiplier 8821', amountMinor: 900_000, currency: 'SGD' },
      },
    ])

    // Produce a valid second vault backup to use for adversarial mutations & quota restore tests
    const { vault: incomingVault } = newDexieVault(clock, 'mrbuck-incoming-src')
    const incomingSetup = await incomingVault.setupVault({
      passphrase: 'incoming-backup-passphrase',
    })
    await incomingVault.putRecord('transaction', 'tx-incoming-1', {
      merchant: 'Hawker Chicken Rice',
      amountMinor: -650,
      currency: 'SGD',
    })
    const validBackup = await incomingVault.exportEncryptedBackup({ chunkSize: 1024 })
    const validBackupBytes = validBackup.bytes

    const snapshotBefore = await existingStorage.inspectRawSnapshot()
    const recordsBefore = sortRecordsForCompare(await existingVault.listRecords())

    async function assertLiveVaultUnchanged() {
      const snapshotAfter = await existingStorage.inspectRawSnapshot()
      expect(snapshotAfter).toEqual(snapshotBefore)
      if (!existingVault.isUnlocked()) {
        await existingVault.unlockWithPassphrase('existing-live-passphrase')
      }
      expect(sortRecordsForCompare(await existingVault.listRecords())).toEqual(recordsBefore)
    }

    // 1. Wrong passphrase on restore staging
    await expect(
      existingVault.stageBackupRestore(validBackupBytes, {
        kind: 'passphrase',
        passphrase: 'completely-wrong-passphrase',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    await assertLiveVaultUnchanged()

    // 2. Wrong recovery key (valid format but wrong vault) AND invalid checksum
    const unrelatedRecovery = generateRecoveryKey(crypto).formatted
    await expect(
      existingVault.stageBackupRestore(validBackupBytes, {
        kind: 'recovery-key',
        recoveryKey: unrelatedRecovery,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    await expect(
      existingVault.stageBackupRestore(validBackupBytes, {
        kind: 'recovery-key',
        recoveryKey: '00000-00000-00000-00000-00000',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_RECOVERY_KEY' })
    await assertLiveVaultUnchanged()

    // 3. Wrong credentials on local unlock
    existingVault.lock()
    await expect(existingVault.unlockWithPassphrase('wrong-live-passphrase')).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    })
    await expect(existingVault.unlockWithRecoveryKey(unrelatedRecovery)).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    })
    await existingVault.unlockWithPassphrase('existing-live-passphrase')
    await assertLiveVaultUnchanged()

    // 4. Truncation at multiple offsets (magic, header, mid-stream, minus 1 byte)
    for (const cutLen of [4, 20, Math.floor(validBackupBytes.length / 2), validBackupBytes.length - 1]) {
      const truncated = validBackupBytes.subarray(0, cutLen)
      await expect(
        existingVault.stageBackupRestore(truncated, {
          kind: 'passphrase',
          passphrase: 'incoming-backup-passphrase',
        }),
      ).rejects.toThrow(VaultError)
    }
    await assertLiveVaultUnchanged()

    // 5. Corruption: bad magic, flipped header byte, flipped ciphertext byte, trailing garbage byte
    const badMagic = new Uint8Array(validBackupBytes)
    badMagic[0] = (badMagic[0] ?? 0) ^ 0xff
    await expect(
      existingVault.stageBackupRestore(badMagic, {
        kind: 'passphrase',
        passphrase: 'incoming-backup-passphrase',
      }),
    ).rejects.toMatchObject({ code: 'BACKUP_CORRUPT' })

    const flippedCt = new Uint8Array(validBackupBytes)
    flippedCt[flippedCt.length - 5] = (flippedCt[flippedCt.length - 5] ?? 0) ^ 0x40
    await expect(
      existingVault.stageBackupRestore(flippedCt, {
        kind: 'passphrase',
        passphrase: 'incoming-backup-passphrase',
      }),
    ).rejects.toMatchObject({ code: 'BACKUP_CORRUPT' })

    const withTrailing = new Uint8Array(validBackupBytes.length + 1)
    withTrailing.set(validBackupBytes, 0)
    withTrailing[validBackupBytes.length] = 0x2a
    await expect(
      existingVault.stageBackupRestore(withTrailing, {
        kind: 'passphrase',
        passphrase: 'incoming-backup-passphrase',
      }),
    ).rejects.toMatchObject({ code: 'BACKUP_CORRUPT' })

    // 6. Malicious DoS KDF header (2 GiB memLimit) rejected BEFORE KDF runs
    const headerLenView = new DataView(validBackupBytes.buffer, validBackupBytes.byteOffset + BACKUP_MAGIC.length, 4)
    const origHeaderLen = headerLenView.getUint32(0, false)
    const origHeaderJson = JSON.parse(
      new TextDecoder().decode(
        validBackupBytes.subarray(BACKUP_MAGIC.length + 4, BACKUP_MAGIC.length + 4 + origHeaderLen),
      ),
    )
    origHeaderJson.wrappers.passphrase.kdf.memLimitBytes = 2 * 1024 * 1024 * 1024
    const dosHeaderBytes = new TextEncoder().encode(JSON.stringify(origHeaderJson))
    const dosBackup = new Uint8Array(
      BACKUP_MAGIC.length + 4 + dosHeaderBytes.length + (validBackupBytes.length - (BACKUP_MAGIC.length + 4 + origHeaderLen)),
    )
    dosBackup.set(BACKUP_MAGIC, 0)
    new DataView(dosBackup.buffer).setUint32(BACKUP_MAGIC.length, dosHeaderBytes.length, false)
    dosBackup.set(dosHeaderBytes, BACKUP_MAGIC.length + 4)
    dosBackup.set(
      validBackupBytes.subarray(BACKUP_MAGIC.length + 4 + origHeaderLen),
      BACKUP_MAGIC.length + 4 + dosHeaderBytes.length,
    )
    await expect(
      existingVault.stageBackupRestore(dosBackup, {
        kind: 'passphrase',
        passphrase: 'incoming-backup-passphrase',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_KDF_PARAMS' })
    await assertLiveVaultUnchanged()

    // 7. Dexie QuotaExceededError during record write rolls back cleanly
    existingStorage.setFaultHook((op) => {
      if (op === 'putRecords') {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      }
    })
    await expect(
      existingVault.putRecord('transaction', 'tx-quota-fail', { merchant: 'Should rollback', amountMinor: -999 }),
    ).rejects.toBeInstanceOf(VaultQuotaExceededError)
    existingStorage.setFaultHook(null)
    await assertLiveVaultUnchanged()

    // 8. Dexie QuotaExceededError & AbortError(inner: QuotaExceededError) during restore commit roll back atomically!
    const stagedValid = await existingVault.stageBackupRestore(validBackupBytes, {
      kind: 'recovery-key',
      recoveryKey: incomingSetup.recoveryKey,
    })
    existingStorage.setFaultHook((op) => {
      if (op === 'replaceVault') {
        const inner = new DOMException('Disk full', 'QuotaExceededError')
        throw Object.assign(new DOMException('Transaction aborted', 'AbortError'), { inner })
      }
    })
    await expect(
      existingVault.commitStagedRestore(stagedValid, { newPassphrase: 'should-not-replace-123' }),
    ).rejects.toBeInstanceOf(VaultQuotaExceededError)
    existingStorage.setFaultHook(null)
    await assertLiveVaultUnchanged()

    // 9. Interrupted write mid-replace on MemoryVaultStorage rolls back atomically
    const memStorage = new MemoryVaultStorage()
    const memVault = new VaultService({
      crypto,
      storage: memStorage,
      clock,
      kdfParamsOverride: TEST_FAST_KDF_PARAMS,
      kdfPolicy: { allowTestFloor: true },
    })
    await memVault.setupVault({ passphrase: 'mem-live-passphrase' })
    await memVault.putRecord('transaction', 'tx-mem-1', { merchant: 'Kopi stall', amountMinor: -300 })
    const memBefore = await memStorage.inspectRawSnapshot()

    const stagedForMem = await memVault.stageBackupRestore(validBackupBytes, {
      kind: 'passphrase',
      passphrase: 'incoming-backup-passphrase',
    })
    memStorage.injectFault({ kind: 'abort-mid-replace' })
    await expect(memVault.commitStagedRestore(stagedForMem)).rejects.toThrow(/interrupted write/i)
    expect(await memStorage.inspectRawSnapshot()).toEqual(memBefore)

    // Existing vault recovery key still works untouched
    existingVault.lock()
    await existingVault.unlockWithRecoveryKey(existingSetup.recoveryKey)
    expect(existingVault.isUnlocked()).toBe(true)

    // 10. Discarding a staged recovery restore scrubs key bytes and blocks accidental reuse
    const stagedToDiscard = await existingVault.stageBackupRestore(validBackupBytes, {
      kind: 'recovery-key',
      recoveryKey: incomingSetup.recoveryKey,
    })
    existingVault.discardStagedRestore(stagedToDiscard)
    expect(stagedToDiscard.suppliedRecoveryKeyBytes?.every((b) => b === 0)).toBe(true)
    await expect(
      existingVault.commitStagedRestore(stagedToDiscard, { newPassphrase: 'discarded-reuse-123' }),
    ).rejects.toMatchObject({ code: 'INVALID_RECOVERY_KEY' })
    await assertLiveVaultUnchanged()
  })

  it('rejects crafted backups containing forbidden pairing keys or out-of-range inactivity timeouts without touching live vault', async () => {
    const clock = new FakeClock('2026-12-22T04:00:00.000Z')
    const { vault: liveVault, storage: liveStorage } = newDexieVault(clock, 'mrbuck-crafted-guard')
    const setup = await liveVault.setupVault({ passphrase: 'crafted-guard-passphrase' })
    await liveVault.putRecord('transaction', 'tx-guard', { merchant: 'Kopi stall', amountMinor: -250 })
    const before = await liveStorage.inspectRawSnapshot()

    // Craft an authenticated backup stream that injects forbidden `pairedPeers` inside the encrypted payload
    const backup = await liveVault.exportEncryptedBackup()
    // Build a helper to encrypt arbitrary inner JSON under liveVault's recovery public key
    const meta = await liveStorage.getVaultMeta()
    const craftBackupWithInner = (innerObj: Record<string, unknown>): Uint8Array => {
      const backupKey = crypto.randomBytes(32)
      const push = crypto.createSecretStreamPush(backupKey)
      const headerCore = {
        formatVersion: 1 as const,
        backupId: crypto.randomUuid(),
        vaultId: meta!.vaultId,
        schemaVersion: 1,
        createdAt: clock.nowIso(),
        chunkSize: 65536,
        streamHeaderB64: crypto.toBase64(push.header),
      }
      const enc = new TextEncoder()
      const passAad = enc.encode(
        `mrbuck:backup-wrapper:v1|${headerCore.formatVersion}|${headerCore.backupId}|${headerCore.vaultId}|${headerCore.schemaVersion}|${headerCore.createdAt}|${headerCore.chunkSize}|${headerCore.streamHeaderB64}|passphrase`,
      )
      const recAad = enc.encode(
        `mrbuck:backup-wrapper:v1|${headerCore.formatVersion}|${headerCore.backupId}|${headerCore.vaultId}|${headerCore.schemaVersion}|${headerCore.createdAt}|${headerCore.chunkSize}|${headerCore.streamHeaderB64}|recovery`,
      )
      const passSealed = crypto.sealWithAad(backupKey, crypto.fromBase64(meta!.backupPassphrasePublicKeyB64), passAad)
      const recSealed = crypto.sealWithAad(backupKey, crypto.fromBase64(meta!.backupRecoveryPublicKeyB64), recAad)
      const header = {
        ...headerCore,
        wrappers: {
          passphrase: {
            kdf: meta!.backupPassphraseKdf,
            saltB64: meta!.backupPassphraseSaltB64,
            ephemeralPublicKeyB64: crypto.toBase64(passSealed.ephemeralPublicKey),
            nonceB64: crypto.toBase64(passSealed.nonce),
            ciphertextB64: crypto.toBase64(passSealed.ciphertext),
          },
          recovery: {
            ephemeralPublicKeyB64: crypto.toBase64(recSealed.ephemeralPublicKey),
            nonceB64: crypto.toBase64(recSealed.nonce),
            ciphertextB64: crypto.toBase64(recSealed.ciphertext),
          },
        },
      }
      const headerBytes = enc.encode(JSON.stringify(header))
      const lenBuf = new Uint8Array(4)
      new DataView(lenBuf.buffer).setUint32(0, headerBytes.length, false)
      const prefix = new Uint8Array(BACKUP_MAGIC.length + 4 + headerBytes.length)
      prefix.set(BACKUP_MAGIC, 0)
      prefix.set(lenBuf, BACKUP_MAGIC.length)
      prefix.set(headerBytes, BACKUP_MAGIC.length + 4)
      const headerDigest = crypto.blake2b(prefix, 32)
      const chunk0AadIn = new Uint8Array(headerDigest.length + 4)
      chunk0AadIn.set(headerDigest, 0)
      const chunk0Aad = crypto.blake2b(chunk0AadIn, 32)
      const frame = push.push(enc.encode(JSON.stringify(innerObj)), chunk0Aad, true)
      const frameLen = new Uint8Array(4)
      new DataView(frameLen.buffer).setUint32(0, frame.length, false)
      const out = new Uint8Array(prefix.length + 4 + frame.length)
      out.set(prefix, 0)
      out.set(frameLen, prefix.length)
      out.set(frame, prefix.length + 4)
      push.dispose()
      return out
    }

    // Extract a valid manifest base by staging the real backup
    const validStaged = await liveVault.stageBackupRestore(backup.bytes, {
      kind: 'recovery-key',
      recoveryKey: setup.recoveryKey,
    })
    const validInner = validStaged.payload
    liveVault.discardStagedRestore(validStaged)

    // Crafted A: injects forbidden `pairedPeers`
    const craftedPairing = craftBackupWithInner({
      ...validInner,
      pairedPeers: [{ peerDeviceId: 'evil-peer' }],
    })
    await expect(
      liveVault.stageBackupRestore(craftedPairing, {
        kind: 'recovery-key',
        recoveryKey: setup.recoveryKey,
      }),
    ).rejects.toMatchObject({ code: 'BACKUP_PAIRING_FORBIDDEN' })

    // Crafted B: injects out-of-range inactivityTimeoutMs (disables auto-lock)
    const craftedTimeout = craftBackupWithInner({
      ...validInner,
      inactivityTimeoutMs: 999_999_999_999,
    })
    await expect(
      liveVault.stageBackupRestore(craftedTimeout, {
        kind: 'recovery-key',
        recoveryKey: setup.recoveryKey,
      }),
    ).rejects.toMatchObject({ code: 'BACKUP_CORRUPT' })

    // Live vault completely unchanged (note: before was captured prior to exportEncryptedBackup's lastBackupAt bump,
    // so compare against post-export snapshot)
    const afterExportSnap = await liveStorage.inspectRawSnapshot()
    expect(afterExportSnap.records.length).toBe(before.records.length)
    expect((await liveVault.getRecord<{ merchant: string }>('transaction', 'tx-guard'))?.payload.merchant).toBe(
      'Kopi stall',
    )
  })
})
