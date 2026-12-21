import test from 'node:test'
import assert from 'node:assert/strict'
import {measureStorage,requestPersistence} from '../probes.mts'
test('persistence requires explicit request and reports actual response',async()=>{
  for (const value of [false,true]) {
    let count=0
    const storage={estimate:async()=>({usage:5,quota:20}),persisted:async()=>false,persist:async()=>{count++;return value}}
    assert.equal((await measureStorage(storage)).availableEstimate,15)
    assert.equal(count,0)
    assert.equal(await requestPersistence(storage),value)
  }
})
