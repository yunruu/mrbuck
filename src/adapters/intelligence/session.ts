import { decode, type Request } from '../../domain/advice.ts'
import { selectFiles } from './assets.ts'

type Progress = (message:string)=>void
export type Result = {answers:(string|null)[];ms:number}
let running:Worker|undefined

function validRequest(req:Request) {
  if (!req.options.length || req.options.length>16) return false
  if (req.names && (req.names.length<2 || req.names.length!==req.options.length)) return false
  return true
}

/** One active job across reviews. Only bounded prompts and local public model files enter the worker. */
export function infer(files:readonly File[],batches:Request[][],signal:AbortSignal,progress:Progress=()=>{}) {
  return new Promise<{results:Result[];coldMs:number;releaseMs:number}>((resolve,reject)=>{
    if (running || signal.aborted || !batches.length ||
      batches.some(b=>!b.length || b.length>20 || b.some(r=>!validRequest(r)))) {
      throw new Error('Invalid or busy local session')
    }
    const selected=selectFiles(files)
    const start=performance.now()
    const worker=new Worker(new URL('./model.worker.ts',import.meta.url),{type:'module'})
    running=worker
    const results:Result[]=[]
    let settled=false
    let coldMs=0
    let last=0
    let timeout=setTimeout(fail,90000)
    function arm(ms:number) {
      clearTimeout(timeout)
      timeout=setTimeout(fail,ms)
    }
    function finish() {
      if (settled) return false
      settled=true
      clearTimeout(timeout)
      signal.removeEventListener('abort',fail)
      worker.onmessage=worker.onerror=worker.onmessageerror=null
      worker.terminate()
      if (running===worker) running=undefined
      return true
    }
    function fail() {
      if (!finish()) return
      reject(new Error(signal.aborted?'Cancelled':'Local suggestions unavailable'))
    }
    function notify(message:string) {
      try { progress(message) } catch { fail() }
    }
    signal.addEventListener('abort',fail,{once:true})
    worker.onerror=e=>{e.preventDefault();fail()}
    worker.onmessageerror=fail
    worker.onmessage=({data})=>{
      if (settled || running!==worker || data?.channel!=='advice') return
      if (data.type==='verified') {
        arm(90000)
        notify('Loading verified model')
      } else if (data.type==='loaded') {
        coldMs=performance.now()-start
        arm(90000)
        notify('Processing locally')
      } else if (data.type==='batch') {
        const batch=batches[results.length]
        const result=data.data
        if (!batch || !Array.isArray(result?.answers) || result.answers.length!==batch.length ||
          typeof result.ms!=='number' || !Number.isFinite(result.ms) || result.ms<0) return fail()
        results.push({answers:batch.map((req,i)=>decode(req,result.answers[i])),ms:result.ms})
        last=performance.now()
        arm(results.length===batches.length ? 5000 : 90000)
        notify('Processed '+results.length+' of '+batches.length+' batches')
      } else if (data.type==='done' && results.length===batches.length) {
        if (finish()) resolve({results,coldMs,releaseMs:performance.now()-last})
      } else fail()
    }
    notify('Verifying local model')
    if (settled) return
    try {
      worker.postMessage({files:selected,batches:batches.map(batch=>batch.map(({prompt,names,options})=>({
        prompt,names,count:options.length,
      })))})
    } catch { fail() }
  })
}
