import { verify } from './assets.ts'

const send = (type:string,data?:unknown)=>self.postMessage({channel:'advice',type,data})
async function start(files:File[],batches:string[][]) {
  if (!('gpu' in navigator)) throw new Error()
  const assets=await verify(files)
  send('verified')
  const url='/ai-runtime/transformers.js'
  const {env,pipeline}=await import(/* @vite-ignore */ url) as typeof import('@huggingface/transformers')
  Object.assign(env,{allowRemoteModels:false,allowLocalModels:true,localModelPath:'/models/',
    useBrowserCache:false,useWasmCache:false,useFSCache:false,
    fetch:async(input:string)=>{
      const address=new URL(input,location.href)
      const prefix='/models/qwen/'
      if (address.origin!==location.origin || !address.pathname.startsWith(prefix)) throw new Error()
      const file=assets.get(address.pathname.slice(prefix.length))
      return file ? new Response(file,{headers:{'Content-Length':String(file.size)}}) :
        new Response(null,{status:404})
    }})
  Object.assign(env.backends.onnx.wasm!,{numThreads:1,wasmPaths:location.origin+'/ai-runtime/'})
  const model=await pipeline('text-generation','qwen',{device:'webgpu',dtype:'q4f16',local_files_only:true})
  try {
    send('loaded')
    for (const batch of batches) {
      const start=performance.now()
      const answers:string[]=[]
      if (batch.length>20) throw new Error()
      for (const content of batch) {
        if (content.length>2500) throw new Error()
        const options={tokenize:false,add_generation_prompt:true,enable_thinking:false} as const
        const prompt=model.tokenizer.apply_chat_template([{role:'user',content}],options)
        const output=await model(prompt as string,{do_sample:false,max_new_tokens:1,return_full_text:false})
        const text=(output[0] as {generated_text:unknown}).generated_text
        answers.push(typeof text==='string' && /^[A-PZ]$/.test(text.trim()) ? text.trim() : '')
      }
      send('batch',{answers,ms:performance.now()-start})
    }
  } finally { await model.dispose() }
  send('done')
}
self.onmessage=({data})=>{void start(data.files,data.batches).catch(()=>send('failed'))}
