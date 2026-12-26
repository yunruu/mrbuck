import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { rendezvous } from './src/test-harness/rendezvous.ts'
import { localRuntime } from './vite.ai.ts'

// Preview only built public assets. Never expose the development server to the LAN.
export default defineConfig(({isPreview})=>{
  const stun=process.env.SYNC_STUN
  if(stun && !/^stun:[a-z0-9.-]+:\d{1,5}$/i.test(stun)) throw Error('Expected STUN host and port')
  return {
    root:'src/test-harness',
    plugins:[rendezvous(),localRuntime(),{
      name:'optional-stun',
      transformIndexHtml:()=>stun?[{tag:'meta',attrs:{name:'stun',content:stun}}]:[],
    }],
    build:{target:'es2023',outDir:'../../dist/sync',emptyOutDir:true,
      rollupOptions:{input:resolve('src/test-harness/sync.html')}},
    preview:{
      host:'0.0.0.0',port:4177,strictPort:true,cors:false,
      ...(isPreview && {https:{cert:readFileSync('.npm-cache/sync-cert.pem'),key:readFileSync('.npm-cache/sync-key.pem')}}),
      headers:{'Content-Security-Policy':"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src data:; connect-src 'self' data: blob:; style-src 'unsafe-inline'; frame-ancestors 'none'"},
    },
  }
})
