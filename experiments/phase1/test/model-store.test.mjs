import test from 'node:test'
import assert from 'node:assert/strict'
import { inventory } from '../prepare.mjs'
import { modelStore } from '../model-store.mts'

export function memory() {
  const data = new Map()
  return {get:async k=>data.get(k),put:async(k,v)=>data.set(k,v),remove:async k=>data.delete(k)}
}
test('recovery validates every part and reconstructed file, protects active data',async()=>{
  const bytes = new Uint8Array([1,2,3])
  const file = await inventory('config.json',bytes,2)
  const db = memory()
  const store = modelStore(db,'revision','q8',[file])
  for (const p of file.parts) await store.stage(p,bytes.slice(p.offset,p.offset+p.size))
  assert.deepEqual(await store.readAsset(file.path),bytes)
  await store.activate()
  await store.purgePartial()
  assert.equal(await store.remaining(),0)
  await assert.rejects(store.stage(file.parts[0],bytes.slice(1)))
  await assert.rejects(store.readAsset('../config.json'))
  await store.removeModel()
  assert.equal(await store.remaining(),3)
})
