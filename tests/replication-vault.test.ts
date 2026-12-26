import { expect, test } from 'vitest'
import { LibsodiumCryptoEngine, MemoryVaultStorage, VaultService } from '../src/index.ts'
import { FakeClock, TEST_FAST_KDF_PARAMS } from './helpers/fixtures.ts'
import { LedgerVault } from '../src/adapters/storage/ledger-vault.ts'
import { openReplica } from '../src/adapters/replication/replica.ts'

async function device(){
  const storage=new MemoryVaultStorage()
  const vault=new VaultService({storage,clock:new FakeClock(),crypto:new LibsodiumCryptoEngine(),
    kdfParamsOverride:TEST_FAST_KDF_PARAMS,kdfPolicy:{allowTestFloor:true}})
  await vault.setupVault({passphrase:'synthetic-passphrase'})
  return {storage,vault,book:new LedgerVault(vault),r:await openReplica(vault)}
}
test('recipient-bound file, denied writes, explicit approval, replay, lock and revocation',async()=>{
  const a=await device(), b=await device(), c=await device()
  const x=a.r.id,y=b.r.id
  await a.r.trust(y,true)
  await b.r.trust(x,true)
  await a.book.commit(0,[{type:'category',id:'tea',name:'PRIVATE_TEA_78423'}],true)
  const file=await a.r.exportFile(y)
  expect(new TextDecoder().decode(file)).not.toContain('PRIVATE_TEA_78423')
  const corrupt=file.slice()
  corrupt[corrupt.length-1]=corrupt[corrupt.length-1]!^1
  await expect(b.r.importFile(x,corrupt)).rejects.toThrow()
  await c.r.trust(x,true)
  await expect(c.r.importFile(x,file)).rejects.toThrow()
  const review=await b.r.importFile(x,file)
  await expect(review.apply(false)).rejects.toThrow()
  b.storage.injectFault({kind:'quota-on-next-write'})
  await expect(review.apply(true)).rejects.toThrow()
  expect((await b.book.read()).revision).toBe(0)
  await review.apply(true)
  expect((await b.book.read()).category('tea').name).toBe('PRIVATE_TEA_78423')
  expect((await b.r.importFile(x,file)).incoming).toHaveLength(0)
  b.vault.lock()
  await expect(b.r.importFile(x,file)).rejects.toThrow()
  await b.vault.unlockWithPassphrase('synthetic-passphrase')
  const again=await openReplica(b.vault)
  expect(again.id).toBe(y)
  await again.revoke(x)
  await expect(again.importFile(x,file)).rejects.toThrow()
  await expect(again.exportFile(x)).rejects.toThrow()
  await expect(again.trust(x,true)).rejects.toThrow()
  for(const d of [a,b,c]) d.vault.lock()
})
test('stale review fails and an informed third peer stops sending',async()=>{
  const a=await device(),b=await device(),c=await device()
  for(const d of [a,b,c]) for(const e of [a,b,c]) if(d!==e) await d.r.trust(e.r.id,true)
  await a.book.commit(0,[{type:'account',id:'a',mode:'manual'}],true)
  const review=await b.r.importFile(a.r.id,await a.r.exportFile(b.r.id))
  await b.book.commit(0,[{type:'account',id:'b',mode:'manual'}],true)
  await expect(review.apply(true)).rejects.toThrow(/Stale/)
  await a.r.revoke(c.r.id)
  await b.r.importFile(a.r.id,await a.r.exportFile(b.r.id))
  await expect(b.r.exportFile(c.r.id)).rejects.toThrow()
  for(const d of [a,b,c]) d.vault.lock()
})

test('persist unknown revocations and retry a failed revocation write',async()=>{
  const a=await device(),b=await device(),c=await device()
  await b.r.trust(a.r.id,true)
  await b.r.inform([c.r.id])
  await expect(b.r.trust(c.r.id,true)).rejects.toThrow()
  const save=b.storage.saveDeviceLocal.bind(b.storage)
  b.storage.saveDeviceLocal=async()=>{throw Error('quota')}
  await expect(b.r.revoke(a.r.id)).rejects.toThrow()
  await expect(b.r.exportFile(a.r.id)).rejects.toThrow()
  b.storage.saveDeviceLocal=save
  await b.r.revoke(a.r.id)
  b.vault.lock()
  await b.vault.unlockWithPassphrase('synthetic-passphrase')
  const fresh=await openReplica(b.vault)
  await expect(fresh.exportFile(a.r.id)).rejects.toThrow()
  for(const d of [a,b,c]) d.vault.lock()
})

test('same-length replacement expires both previews and flags reassessment of saved totals',async()=>{
  const a=await device(),b=await device()
  const {openPlanning}=await import('../src/adapters/storage/planning-vault.ts')
  const {openReview}=await import('../src/adapters/statements/session.ts')
  const {money}=await import('../src/domain/values.ts')
  const month='2027-01',posted=month+'-01'
  const profile={incomes:[{id:'salary',kind:'fixed' as const,status:'estimated' as const,amount:50000}],
    commitments:[],goals:[],budgets:[]}
  await a.r.trust(b.r.id,true)
  await b.r.trust(a.r.id,true)
  await a.book.commit(0,[{type:'account',id:'a',mode:'manual'},{type:'add',id:'t',account:'a',
    status:'recorded',posted,amount:money(-100)}],true)
  await (await b.r.importFile(a.r.id,await a.r.exportFile(b.r.id))).apply(true)
  await a.book.commit(2,[{type:'edit',id:'t',posted,amount:money(-500)}],true)
  await b.book.commit(2,[{type:'edit',id:'t',posted,amount:money(-1500)}],true)
  const p=await openPlanning(a.vault,month)
  p.propose(profile)
  await p.approve(true)
  const stale=await openPlanning(a.vault,month)
  stale.propose({...profile,override:45000})
  const statement=await openReview(a.vault)
  const review=await a.r.importFile(b.r.id,await b.r.exportFile(a.r.id))
  expect(review.conflicts).toHaveLength(1)
  await review.apply(true,review.conflicts[0]!.choices.filter(k=>k.startsWith(a.r.id)))
  await expect(stale.approve(true)).rejects.toThrow()
  expect(statement.signal.aborted).toBe(true)
  const current=(await openPlanning(a.vault,month)).view()
  expect(current.current?.plan.spent).toBe(500)
  expect((await a.book.read()).totals().spending).toBe(1500)
  expect(current.reassess).toBe(true)
  a.vault.lock(); b.vault.lock()
})

test('100 durable offline exchanges recover after interruption, reversed delivery and replay', async()=>{
  for(let n=0;n<100;n++){
    const a=await device(),b=await device()
    try {
      await a.r.trust(b.r.id,true)
      await b.r.trust(a.r.id,true)
      await a.book.commit(0,[{type:'category',id:'tea',name:'Tea'}],true)
      const seed=await a.r.exportFile(b.r.id)
      await (await b.r.importFile(a.r.id,seed)).apply(true)
      await a.book.commit(1,[{type:'removeCategory',id:'tea'}],true)
      await b.book.commit(1,[{type:'category',id:'tea',name:'Tea '+n}],true)
      await b.book.commit(2,[{type:'account',id:'bank'+n,mode:'manual'}],true)
      const initial=await a.r.exportFile(b.r.id)
      const incoming=await b.r.exportFile(a.r.id)
      await expect(a.r.importFile(b.r.id,incoming.subarray(0,41+n))).rejects.toThrow()
      const review=await a.r.importFile(b.r.id,incoming)
      const discard=review.conflicts[0]!.choices.filter(id=>id.startsWith(n%2?a.r.id:b.r.id))
      a.storage.injectFault({kind:'quota-on-next-write'})
      await expect(review.apply(true,discard)).rejects.toThrow()
      expect((await a.book.read()).revision).toBe(2)
      await review.apply(true,discard)
      const settled=await a.r.exportFile(b.r.id)
      await (await b.r.importFile(a.r.id,settled)).apply(true)
      for(const old of [initial,seed,settled]) expect((await b.r.importFile(a.r.id,old)).incoming.length).toBe(0)
      expect((await a.book.read()).categories()).toEqual((await b.book.read()).categories())
      expect((await a.book.read()).accountModes()).toEqual((await b.book.read()).accountModes())
      expect((await b.book.read()).categories().length).toBe(n%2)
    } finally {a.vault.lock();b.vault.lock()}
  }
})

test('restoring financial history mints fresh credentials and forwarded batches require separate consent',async()=>{
  const a=await device(),b=await device(),c=await device()
  await a.r.trust(b.r.id,true)
  await a.book.commit(0,[{type:'account',id:'card',mode:'manual'}],true)
  await a.r.snapshot(b.r.id)
  const backup=await a.vault.exportEncryptedBackup()
  const stage=await b.vault.stageBackupRestore(backup.bytes,{kind:'passphrase',passphrase:'synthetic-passphrase'})
  await b.vault.commitStagedRestore(stage)
  const restored=await openReplica(b.vault)
  expect(restored.peers()).toEqual([])
  expect([a.r.id,b.r.id]).not.toContain(restored.id)
  await restored.trust(c.r.id,true)
  await c.r.trust(restored.id,true)
  const review=await c.r.importFile(restored.id,await restored.exportFile(c.r.id))
  await expect(review.apply(true)).rejects.toThrow(/forwarded/)
  await review.apply(true,[],true)
  expect((await c.book.read()).revision).toBe(1)
  for(const d of [a,b,c]) d.vault.lock()
})

test('aggregate trust capacity is atomic and leaves room to revoke a known pin',async()=>{
  const a=await device(),b=await device()
  await a.r.trust(b.r.id,true)
  await b.r.trust(a.r.id,true)
  const keys=Array.from({length:65},(_,i)=>i.toString(16).padStart(64,'0'))
  await a.r.inform(keys.slice(0,63))
  await expect(a.r.inform(keys.slice(62))).rejects.toThrow(/capacity/)
  expect(a.r.blocked().length).toBe(63)
  expect((await b.r.importFile(a.r.id,await a.r.exportFile(b.r.id))).incoming.length).toBe(0)
  await a.r.revoke(b.r.id)
  expect(a.r.blocked().length).toBe(64)
  a.vault.lock();b.vault.lock()
})
