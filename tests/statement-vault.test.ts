import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { DexieVaultStorage, LibsodiumCryptoEngine, VaultService } from '../src/index.ts'
import { LedgerVault } from '../src/adapters/storage/ledger-vault.ts'
import { openReview } from '../src/adapters/statements/session.ts'
import { FakeClock, TEST_FAST_KDF_PARAMS, findCanariesInSnapshot } from './helpers/fixtures.ts'

test('cancel, stale preview, denied storage, interruption and recovery keep a single reviewed month',async () => {
  const storage = new DexieVaultStorage('synthetic-import')
  const crypto = new LibsodiumCryptoEngine()
  await crypto.init()
  const vault = new VaultService({storage,crypto,clock:new FakeClock(),
    kdfParamsOverride:TEST_FAST_KDF_PARAMS,kdfPolicy:{allowTestFloor:true}})
  const passphrase = 'synthetic-month-passphrase'
  const merchant = 'PRIVATE_STATEMENT_MERCHANT'
  const files = [{account:'bank',digest:'a'.repeat(64),rows:[['POSB'],
    ['Posting Date','Description','Amount','Currency'],['01/01/2026',merchant,'10','SGD'],
    ['02/01/2026','Tax','1','SGD'],['TOTAL','11','0']]}]
  const read = new LedgerVault(vault)
  try {
    await vault.setupVault({passphrase})
    const cancelled = await openReview(vault)
    const draft = cancelled.review('2026-01',files,new Map())
    const choices = new Map([[draft.rows[0]!.id,{alias:'Tea'}]])
    cancelled.review('2026-01',files,choices)
    await expect(cancelled.approve(false)).rejects.toThrow()
    cancelled.cancel()
    await expect(cancelled.approve(true)).rejects.toThrow()
    const locked = await openReview(vault)
    locked.review('2026-01',files,choices)
    vault.lock()
    await vault.unlockWithPassphrase(passphrase)
    await expect(locked.approve(true)).rejects.toThrow()
    expect((await read.read()).revision).toBe(0)
    const stale = await openReview(vault)
    stale.review('2026-01',files,choices)
    await read.commit(0,[{type:'category',id:'food',name:'Food'}],true)
    await expect(stale.approve(true)).rejects.toThrow(/Stale/)
    const before = await storage.inspectRawSnapshot()
    for (const failure of ['QuotaExceededError','AbortError']) {
      const denied = await openReview(vault)
      denied.review('2026-01',files,choices)
      storage.setFaultHook(op => { if (op === 'putRecords') throw new DOMException('Interrupted',failure) })
      await expect(denied.approve(true)).rejects.toThrow()
      storage.setFaultHook(null)
      expect(await storage.inspectRawSnapshot()).toEqual(before)
      expect((await read.read()).aliases().size).toBe(0)
    }
    const session = await openReview(vault)
    const review = session.review('2026-01',files,choices)
    review.changes.length = 0
    const saved = await session.approve(true)
    expect(saved.totals().spending).toBe(1100)
    expect(saved.aliases().size).toBe(1)
    expect(findCanariesInSnapshot(await storage.inspectRawSnapshot(),[merchant])).toEqual([])
    const {bytes} = await vault.exportEncryptedBackup()
    const stage = await vault.stageBackupRestore(bytes,{kind:'passphrase',passphrase})
    await vault.commitStagedRestore(stage,{})
    const again = await openReview(vault)
    expect(again.review('2026-01',files,new Map()).counts.skipped).toBe(2)
    again.cancel()
  } finally {
    vault.lock()
    await storage.deleteDatabase()
    await storage.close()
  }
})
