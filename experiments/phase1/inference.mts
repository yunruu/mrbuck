import type { Asset } from './contracts.mjs'
export type Job = {
  revision:string,build:string,variant:'q4f16'|'q8',backend:'webgpu'|'wasm',files:Asset[], batches:boolean
}
export function run(job:Job,signal:AbortSignal,progress:(s:string)=>void,
  factory=()=>new Worker('/inference.worker.mts',{type:'module'})) {
  return new Promise<unknown>((resolve,reject)=>{
    signal.throwIfAborted()
    const worker = factory()
    const abort = ()=>finish(false,'Cancelled')
    const timer = setTimeout(()=>finish(false,'Worker timed out'),15*60*1000)
    function finish(ok:boolean,value:unknown) {
      clearTimeout(timer)
      signal.removeEventListener('abort',abort)
      worker.terminate()
      if(ok) resolve(value)
      else reject(Error(String(value)))
    }
    signal.addEventListener('abort',abort,{once:true})
    worker.onerror = e=>finish(false,e.message)
    worker.onmessageerror = ()=>finish(false,'Unreadable worker response')
    worker.onmessage = ({data})=>{
      if(data.type==='progress') progress(data.value)
      else finish(data.type==='done',data.value)
    }
    worker.postMessage(job)
  })
}
export const runKnownAnswer = async(job:Job,s:AbortSignal,p:(s:string)=>void)=>
  await run({...job,batches:false},s,p)===true
export const runBatches = (job:Job,s:AbortSignal,p:(s:string)=>void)=>run({...job,batches:true},s,p)
