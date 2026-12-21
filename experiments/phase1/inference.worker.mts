import { modelStore, openStore } from './model-store.mts'
import { rows, settings, known, labels, facts } from './fixtures.mjs'
import { score, stats } from './scoring.mts'
import type { Job } from './inference.mts'

const send = (type:string,value:unknown)=>postMessage({type,value})
async function execute(job:Job) {
  const start = performance.now()
  const store = modelStore(await openStore('models'),job.revision,job.variant,job.files,job.backend,job.build)
  if(job.batches && !await store.active()) throw Error('Complete installation first')
  const modulePath = '/transformers.js'
  const {env,pipeline} = await import(modulePath)
  Object.assign(env,{allowRemoteModels:false,allowLocalModels:true,localModelPath:'/models/',
    useBrowserCache:false,useWasmCache:false,useFSCache:false,
    fetch:async(input:string)=>{
      const url = new URL(input,location.href)
      if(url.origin!==location.origin || !url.pathname.startsWith('/models/qwen/'))
        throw Error('Unexpected model request')
      const path = url.pathname.slice('/models/qwen/'.length)
      if(!job.files.some(f=>f.path===path)) return new Response(null,{status:404})
      const data = await store.readAsset(path)
      return new Response(data,{headers:{'Content-Length':String(data.length)}})
    }})
  Object.assign(env.backends.onnx.wasm,{numThreads:1,wasmPaths:location.origin+'/'})
  send('progress','Loading verified local assets')
  const model = await pipeline('text-generation','qwen',{
    device:job.backend,dtype:job.variant,local_files_only:true
  })
  try {
    const coldMs = performance.now()-start
    async function generate(content:string) {
      const prompt = model.tokenizer.apply_chat_template([{role:'user',content}],
        {tokenize:false,add_generation_prompt:true,enable_thinking:false})
      const [response] = await model(prompt,{...settings,return_full_text:false})
      return String(response.generated_text).trim()
    }
    if(!job.batches) return (await generate(known))==='7'
    const prompt = [
      'Classify every numbered description. Use only '+labels.join(', ')+'.',
      'Return one JSON object only. Preserve every ID from 1 to 20 as a key in labels.',
      'Replace each ? below with one category. Keep reason and remaining unchanged.',
      JSON.stringify({labels:Object.fromEntries(rows.map(r=>[r.id+1,'?'])),reason:'budget minus spent',remaining:facts.remaining}),
      'Facts: '+JSON.stringify(facts),
      ...rows.map(r=>(r.id+1)+'. '+r.description)
    ].join('\n')
    const results = []
    for(let i=1;i<=5;i++) {
      send('progress','Batch '+i+' of 5')
      const then = performance.now()
      const result = score(await generate(prompt))
      results.push({...result,ms:performance.now()-then})
    }
    return {coldMs,results,...stats(results.map(r=>r.ms))}
  } finally { await model.dispose() }
}

onmessage = ({data})=>execute(data).then(r=>send('done',r),e=>send('error',e.message))
