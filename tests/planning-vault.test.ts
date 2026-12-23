import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { DexieVaultStorage, LibsodiumCryptoEngine, VaultService } from '../src/index.ts'
import { LedgerVault } from '../src/adapters/storage/ledger-vault.ts'
import { openPlanning } from '../src/adapters/storage/planning-vault.ts'
import { money } from '../src/domain/index.ts'
import { FakeClock, TEST_FAST_KDF_PARAMS, findCanariesInSnapshot } from './helpers/fixtures.ts'

const month = '2027-01'
const id = 'PRIVATE_INCOME_9876'
const profile = {incomes:[{id,kind:'fixed' as const,status:'estimated' as const,amount:400000}],
  commitments:[],goals:[],budgets:[{id:'tea',amount:10000,roll:true}]}
test('encrypted approval, discard, races, reassessment, close and audited reopen',async () => {
  const storage = new DexieVaultStorage('synthetic-plan')
  const crypto = new LibsodiumCryptoEngine()
  await crypto.init()
  const vault = new VaultService({storage,crypto,clock:new FakeClock(),
    kdfParamsOverride:TEST_FAST_KDF_PARAMS,kdfPolicy:{allowTestFloor:true}})
  const passphrase = 'synthetic-plan-passphrase'
  const book = new LedgerVault(vault)
  const open = () => openPlanning(vault,month)
  try {
    await vault.setupVault({passphrase})
    await book.commit(0,[{type:'account',id:'a',mode:'hybrid'},{type:'category',id:'tea',name:'Tea'}],true)
    const rejected = await open()
    rejected.propose(profile)
    await expect(rejected.approve(false)).rejects.toThrow()
    rejected.discard()
    await expect(rejected.approve(true)).rejects.toThrow()
    expect((await vault.listRecords('preference')).length).toBe(0)
    const stale = await open()
    stale.propose(profile)
    const first = await open()
    const proposal = first.propose(profile)
    proposal.plan.headroom = 0
    await first.approve(true)
    await expect(stale.approve(true)).rejects.toThrow(/Stale/)
    const repeat = await open()
    expect(repeat.propose(profile).changed).toBe(false)
    expect(repeat.view().current?.plan.headroom).toBe(400000)
    repeat.propose({...profile,override:350000})
    await book.commit(2,[{type:'add',id:'import',source:'source',account:'a',status:'recorded',
      posted:month+'-05',amount:money(-5000)},{type:'decide',id:'import',category:'tea',scope:'once'}],true)
    await expect(repeat.approve(true)).rejects.toThrow(/Stale/)
    const edit = await open()
    expect(edit.view().reassess).toBe(true)
    expect(edit.propose(profile).differences).toContain('spent')
    await edit.approve(true)
    const close = await open()
    expect(() => close.close([])).toThrow()
    expect(close.close([{account:'a',status:'confirmed'}]).rolled).toBe(5000)
    await close.approve(true)
    const again = await open()
    expect(() => again.close([{account:'a',status:'confirmed'}])).toThrow()
    expect(again.view().history.length).toBe(3)
    const next = await openPlanning(vault,'2027-02')
    expect(next.propose(profile).plan.categories[0]?.incoming).toBe(5000)
    again.reopen()
    await again.approve(true)
    await expect(next.approve(true)).rejects.toThrow(/Stale/)
    const session = await open()
    expect(session.view().history.map(e=>e.type)).toEqual(['plan','plan','close','reopen'])
    session.propose({...profile,override:350000})
    const {bytes} = await vault.exportEncryptedBackup()
    expect(findCanariesInSnapshot(await storage.inspectRawSnapshot(),[id])).toEqual([])
    vault.lock()
    await vault.unlockWithPassphrase(passphrase)
    await expect(session.approve(true)).rejects.toThrow()
    const staged = await vault.stageBackupRestore(bytes,{kind:'passphrase',passphrase})
    await vault.commitStagedRestore(staged,{})
    expect((await open()).view().history.length).toBe(4)
  } finally {
    vault.lock()
    await storage.deleteDatabase()
    await storage.close()
  }
})
