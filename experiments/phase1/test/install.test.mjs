import test from 'node:test'
import assert from 'node:assert/strict'
import { inventory } from '../prepare.mjs'
import { modelStore } from '../model-store.mts'
import { createInstaller } from '../install.mts'
test('setup requires explicit retry, rejects corruption and failed known answer', async()=>{
  const bytes = new Uint8Array([1,2,3])
  const file = await inventory('config.json',bytes,2)
  const data = new Map()
  const db = {get:async k=>data.get(k),put:async(k,v)=>data.set(k,v),remove:async k=>data.delete(k)}
  const store = modelStore(db,'rev','q8',[file])
  let calls=0, valid=false
  const setup = createInstaller(store,async p=>{
    calls++
    return calls===2 ? new Uint8Array([9]) : bytes.slice(p.offset,p.offset+p.size)
  }, async()=>valid)
  await assert.rejects(setup.install(),/integrity/)
  assert.equal(await store.remaining(),1)
  assert.equal(calls,2)
  await assert.rejects(setup.install(),/local test/)
  assert.equal(await store.active(),false)
  valid=true
  await setup.install()
  assert.equal(calls,3)
  assert.equal(await store.active(),true)
  assert.equal(setup.transferred,4)
})
test('quota and interruption retain reusable parts until explicit cleanup',async()=>{
  const bytes = new Uint8Array([1,2,3])
  const file = await inventory('config.json',bytes,2)
  const data = new Map()
  const store = modelStore({
    get:async k=>data.get(k),remove:async k=>data.delete(k),
    put:async(k,v)=>{if(data.size) throw new DOMException('full','QuotaExceededError');data.set(k,v)}
  },'rev','q8',[file])
  const abort = new AbortController()
  const setup = createInstaller(store,p=>bytes.slice(p.offset,p.offset+p.size),async()=>true,()=>abort.abort())
  await assert.rejects(setup.install(abort.signal),{name:'AbortError'})
  assert.equal(await store.remaining(),1)
  await assert.rejects(setup.install(),{name:'QuotaExceededError'})
  assert.equal(await store.remaining(),1)
  await store.purgePartial()
  assert.equal(await store.remaining(),3)
})
