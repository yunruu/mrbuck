import { decode, type Request } from '../../domain/advice.ts'
import { selectFiles } from './assets.ts'

type Progress = (message:string)=>void
export type Result = {answers:(string|null)[];ms:number}
let running:Worker|undefined

/** One active job across reviews. Only bounded prompts and local public model files enter the worker. */
export function infer(files:readonly File[],batches:Request[][],signal:AbortSignal,progress:Progress=()=>{}) {
  return new Promise<{results:Result[];coldMs:number;releaseMs:number}>((resolve,reject)=>{
    if (running || signal.aborted || !batches.length || batches.some(b=>!b.length || b.length>20)) {
      throw new Error('Invalid or busy local session')
    }
    const selected=selectFiles(files)
    const start=performance.now()
    const worker=new Worker(new URL('./model.worker.ts',import.meta.url),{type:'module'})
    running=worker
    const results:Result[]=[]
    let coldMs=0
    let last=0
    let timeout=setTimeout(fail,90000)
    function finish() {
      clearTimeout(timeout)
      signal.removeEventListener('abort',fail)
      worker.terminate()
      running=undefined
    }
    function fail() {
      finish()
      reject(new Error(signal.aborted?'Cancelled':'Local suggestions unavailable'))
    }
    signal.addEventListener('abort',fail,{once:true})
    worker.onerror=e=>{e.preventDefault();fail()}
    worker.onmessageerror=fail
    worker.onmessage=({data})=>{
      if (running!==worker || data?.channel!=='advice') return
      if (data.type==='verified') progress('Loading verified model')
      else if (data.type==='loaded') {
        coldMs=performance.now()-start
        progress('Processing locally')
      } else if (data.type==='batch') {
        const batch=batches[results.length]
        const result=data.data
        if (!batch || !Array.isArray(result?.answers) || result.answers.length!==batch.length) return fail()
        results.push({answers:batch.map((req,i)=>decode(req,result.answers[i])),ms:result.ms})
        last=performance.now()
        clearTimeout(timeout)
        timeout=setTimeout(fail,results.length===batches.length ? 5000 : 90000)
        progress('Processed '+results.length+' of '+batches.length+' batches')
      } else if (data.type==='done' && results.length===batches.length) {
        finish()
        resolve({results,coldMs,releaseMs:performance.now()-last})
      } else fail()
    }
    try {
      progress('Verifying local model')
      worker.postMessage({files:selected,batches:batches.map(batch=>batch.map(r=>r.prompt))})
    } catch { fail() }
  })
}
