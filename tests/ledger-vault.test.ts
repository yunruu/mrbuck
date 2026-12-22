import 'fake-indexeddb/auto'
import { afterEach, expect, test, vi } from 'vitest'
import { DexieVaultStorage, LibsodiumCryptoEngine, VaultQuotaExceededError, VaultService } from '../src/index.ts'
import { MAX_BACKUP_PLAINTEXT_BYTES } from '../src/vault/backup-format.ts'
import { LedgerVault } from '../src/adapters/storage/ledger-vault.ts'
import { money, type Change } from '../src/domain/index.ts'
import { FakeClock, TEST_FAST_KDF_PARAMS, findCanariesInBytes, findCanariesInSnapshot } from './helpers/fixtures.ts'

const account = 'CANARY_PRIVATE_ACCOUNT_9021'
const merchant = 'CANARY_PRIVATE_SHOP_8793'
const category = 'CANARY_PRIVATE_CATEGORY_2147'
const source = 'CANARY_PRIVATE_SOURCE_4672'
const payer = 'CANARY_PRIVATE_PAYER_2367'
const alias = 'CANARY_PRIVATE_ALIAS_8355'
const canaries = [account, merchant, category, source, payer, alias]
const passphrase = 'synthetic-phase-three-passphrase'
const signals = { merchant, payer, mcc: '5812' }
const setup = [
  { type: 'account', id: account, mode: 'hybrid' },
  { type: 'category', id: category, name: 'Food', colour: '#abc123' },
  { type: 'category', id: 'sub', name: 'Tea', parent: category },
  { type: 'alias', merchant: alias, canonical: merchant },
  { type: 'rule', id: 'r', category, match: { mcc: '1234' } },
] as const
const purchase = { type: 'add', id: 'p', account, signals, source, posted: '2026-12-21',
  amount: money(-101), status: 'recorded' } as const
const changes: Change[] = [...setup, purchase, { type: 'decide', id: 'p', category, scope: 'remember' },
  { ...purchase, id: 'y', source: 'second' }, { type: 'decide', id: 'y', category: 'sub', scope: 'once' },
  { ...purchase, id: 'z', source: 'third', splits: [{ category, minor: -51 }, { category: 'sub', minor: -50 }] },
  { type: 'reverse', id: 'rev', original: 'z', posted: '2026-12-22' }]

const stores: DexieVaultStorage[] = []
afterEach(async () => {
  for (const store of stores.splice(0)) {
    await store.deleteDatabase()
    await store.close()
  }
})

async function create(empty = false) {
  const storage = new DexieVaultStorage('ledger-test-' + stores.length)
  stores.push(storage)
  const crypto = new LibsodiumCryptoEngine()
  await crypto.init()
  const vault = new VaultService({ storage, crypto, clock: new FakeClock(),
    kdfParamsOverride: TEST_FAST_KDF_PARAMS, kdfPolicy: { allowTestFloor: true } })
  const setup = empty ? null : await vault.setupVault({ passphrase, inactivityTimeoutMs: 120000 })
  return { storage, vault, adapter: new LedgerVault(vault), setup }
}

test('encrypted ledger survives lock and both clean-device restore routes with no plaintext canaries', async () => {
  const original = await create()
  const saved = await original.adapter.commit(0, changes, true)
  original.vault.lock()
  await expect(original.adapter.read()).rejects.toThrow()
  await expect(original.adapter.commit(saved.revision, [purchase], true)).rejects.toThrow()
  await original.vault.unlockWithPassphrase(passphrase)
  expect((await original.adapter.read()).entries()).toEqual(saved.entries())
  const { bytes } = await original.vault.exportEncryptedBackup()
  expect(findCanariesInBytes(bytes, canaries)).toEqual([])
  expect(findCanariesInSnapshot(await original.storage.inspectRawSnapshot(), canaries)).toEqual([])
  for (const route of [{ kind: 'passphrase', passphrase },
    { kind: 'recovery-key', recoveryKey: original.setup!.recoveryKey }] as const) {
    const clean = await create(true)
    const staged = await clean.vault.stageBackupRestore(bytes, route)
    await clean.vault.commitStagedRestore(staged, route.kind === 'recovery-key'
      ? { newPassphrase: 'replacement-passphrase-0234' } : {})
    const restored = await clean.adapter.read()
    expect(restored.entries()).toEqual(saved.entries())
    expect(restored.categories()).toEqual(saved.categories())
    expect(restored.accountModes()).toEqual(saved.accountModes())
    expect(restored.totals().spending).toBe(202)
    expect(restored.suggest({ ...signals, merchant: alias })).toEqual({ reason: 'learned', category })
    expect(restored.suggest({ mcc: '1234' }).reason).toBe('rule')
    expect(restored.classification('y').reason).toBe('once')
    expect(findCanariesInSnapshot(await clean.storage.inspectRawSnapshot(), canaries)).toEqual([])
  }
})

test('approval, stale revision, competing writes, invalid batch, corrupt format and quota fail closed', async () => {
  const { vault, storage, adapter } = await create()
  await expect(adapter.commit(0, changes, false)).rejects.toThrow()
  expect((await adapter.read()).revision).toBe(0)
  const write = adapter.commit(0, changes, true)
  await expect(new LedgerVault(vault).commit(0, setup, true)).rejects.toThrow()
  const { revision } = await write
  const snapshot = await storage.inspectRawSnapshot()
  await expect(adapter.commit(0, setup, true)).rejects.toThrow()
  await expect(adapter.commit(revision, [...setup, { ...purchase, source: 'conflict' }], true)).rejects.toThrow()
  storage.setFaultHook(op => { if (op === 'putRecords') throw new DOMException('Full', 'QuotaExceededError') })
  await expect(adapter.commit(revision, setup, true)).rejects.toBeInstanceOf(VaultQuotaExceededError)
  storage.setFaultHook(null)
  expect(await storage.inspectRawSnapshot()).toEqual(snapshot)
  const [record] = await vault.listRecords('transaction')
  await vault.putRecord('transaction', record!.id, { version: 2, changes: [] })
  await expect(adapter.read()).rejects.toThrow()
  await expect(adapter.commit(0, setup, true)).rejects.toThrow()
})

test('10,000 synthetic ledger entries persist, reload and classify', async () => {
  const { adapter, vault } = await create()
  const batch = [...setup, ...Array.from({ length: 10000 }, (_, i) => ({
    ...purchase, id: String(i), source: String(i),
  })), { type: 'decide', id: '0', category, scope: 'remember' }] as const
  const start = performance.now()
  await adapter.commit(0, batch, true)
  const persisted = performance.now()
  const ledger = await adapter.read()
  expect(ledger.reviewQueue()).toEqual([])
  expect(ledger.totals().spending).toBe(1010000)
  const end = performance.now()
  const { bytes } = await vault.exportEncryptedBackup()
  console.info('Synthetic ledger benchmark', { writeMs: persisted - start, readAndReportMs: end - persisted,
    backupBytes: bytes.byteLength, processMaxRssKiB: process.resourceUsage().maxRSS })
})

test('lock during a pending read prevents a write with a cleared key', async () => {
  const { vault, storage, adapter } = await create()
  const before = await storage.inspectRawSnapshot()
  const list = storage.listRecords.bind(storage)
  vi.spyOn(storage, 'listRecords').mockImplementationOnce(async () => {
    const records = await list()
    vault.lock()
    return records
  })
  await expect(adapter.commit(0, changes, true)).rejects.toMatchObject({ code: 'VAULT_LOCKED' })
  expect(vault.getDecryptedProjectionCacheSize()).toBe(0)
  expect(await storage.inspectRawSnapshot()).toEqual(before)
})

test('lock after atomic write withholds plaintext and requires reloading the durable revision', async () => {
  const { vault, storage, adapter } = await create()
  const put = storage.putRecordsAtomic.bind(storage)
  vi.spyOn(storage, 'putRecordsAtomic').mockImplementationOnce(async (...args) => {
    await put(...args)
    vault.lock()
  })
  await expect(adapter.commit(0, changes, true)).rejects.toMatchObject({ code: 'VAULT_LOCKED' })
  expect(vault.getDecryptedProjectionCacheSize()).toBe(0)
  await vault.unlockWithPassphrase(passphrase)
  expect((await adapter.read()).totals().spending).toBe(202)
})

test('oversized backup plaintext fails before reminder update', async () => {
  const { vault, storage, adapter } = await create()
  await adapter.commit(0, changes, true)
  const before = await storage.inspectRawSnapshot()
  // Substitute only the encoded inner payload, leaving digest and vault operations real.
  const encode = TextEncoder.prototype.encode
  const encoder = vi.spyOn(TextEncoder.prototype, 'encode').mockImplementation(function (this: TextEncoder, input) {
    if (input?.startsWith('{"manifest":')) return new Uint8Array(MAX_BACKUP_PLAINTEXT_BYTES + 1)
    return encode.call(this, input)
  })
  try {
    await expect(vault.exportEncryptedBackup()).rejects.toThrow(/restore size limit/)
  } finally {
    encoder.mockRestore()
  }
  expect(await storage.inspectRawSnapshot()).toEqual(before)
})

test('unknown command and nested fields cannot smuggle raw files or executable content into history', async () => {
  const { storage, adapter } = await create()
  const snapshot = await storage.inspectRawSnapshot()
  const extra = { raw: 'CANARY_PRIVATE_RAW_ATTACHMENT' }
  for (const entry of [{ ...purchase, ...extra }, { ...purchase, amount: { ...money(-101), ...extra } },
    { ...purchase, signals: { ...signals, ...extra } }, { ...purchase, splits: [
      { category, minor: -50, ...extra }, { category, minor: -51 }] }]) {
    await expect(adapter.commit(0, [...setup, entry], true)).rejects.toThrow()
  }
  expect(await storage.inspectRawSnapshot()).toEqual(snapshot)
})
