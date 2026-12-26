import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

// Only pinned public runtime files. No model files or statement routes.
const paths = new Map([
  ['transformers.js','@huggingface/transformers/dist/transformers.min.js'],
  ...['mjs','wasm'].map(ext=>{
    const name = 'ort-wasm-simd-threaded.asyncify.'+ext
    return [name,'onnxruntime-web/dist/'+name] as const
  }),
])
const assetFile = (rel:string) => fileURLToPath(new URL('./node_modules/'+rel,import.meta.url))

export function localRuntime():Plugin {
  return {
    name:'local-inference-runtime',
    configureServer(server) {
      server.middlewares.use('/ai-runtime',(req,res)=>{
        const key=new URL(req.url ?? '/','http://localhost').pathname.replace(/^\/+/,'')
        const path=paths.get(key)
        if (!path || req.method!=='GET') return res.writeHead(404).end()
        res.setHeader('Content-Type',path.endsWith('wasm')?'application/wasm':'text/javascript')
        res.end(readFileSync(assetFile(path)))
      })
    },
    generateBundle() {
      for (const [name,path] of paths) this.emitFile({type:'asset',fileName:'ai-runtime/'+name,
        source:readFileSync(assetFile(path))})
    },
  }
}
