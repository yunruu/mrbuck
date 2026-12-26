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
