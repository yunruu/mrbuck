import test from 'node:test'
import assert from 'node:assert/strict'
import {run} from '../inference.mts'
test('dedicated worker terminates on success, failure or cancellation',async()=>{
  for (const mode of ['done','error','abort']) {
    let ended=false
    const c=new AbortController()
    const worker={postMessage(){queueMicrotask(()=>mode==='abort'?c.abort():worker.onmessage({data:{type:mode,value:true}}))},
      terminate(){ended=true}}
    const result=run({},c.signal,()=>{},()=>worker)
    if(mode==='done') assert.equal(await result,true)
    else await assert.rejects(result)
    assert.equal(ended,true)
  }
})
