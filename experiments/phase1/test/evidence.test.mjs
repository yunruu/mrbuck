import test from 'node:test'
import assert from 'node:assert/strict'
import {eligible} from '../evidence.mts'
test('missing observations, emulation, warnings and short runs cannot pass',()=>{
  const record={physical:true,offline:true,verified:true,thermalWarnings:0,crashes:0,
    results:Array(5).fill({ms:5,valid:true,correct:18})}
  assert.ok(eligible(record))
  for(const change of [{thermalWarnings:null},{physical:false},{results:[]},{offline:false},{crashes:1}])
    assert.ok(!eligible({...record,...change}))
})
