import {test} from 'node:test'
import assert from 'node:assert/strict'
import {score,rank,stats} from '../scoring.mts'
import {rows} from '../fixtures.mjs'
test('scoring requires exact labels, explanation and eligible measurements',()=>{
  const ok = JSON.stringify({labels:rows.map(r=>r.expected),reason:'budget minus spent',remaining:2000})
  assert.equal(score(ok).correct,20)
  assert.equal(score(ok.replace('2000','2001')).valid,false)
  assert.equal(score('bad').correct,0)
  const a = {eligible:true,correct:95,installed:500,transfer:500}
  const b = {...a,installed:600,correct:96}
  assert.equal(rank([a,b]),b)
  assert.equal(rank([a,{...b,correct:95}]),a)
  assert.equal(rank([{...a,eligible:false}]),undefined)
  assert.equal(rank([a,a]),undefined)
  assert.deepEqual(stats([5,4,3,2,1]),{median:3,p95:5})
})
