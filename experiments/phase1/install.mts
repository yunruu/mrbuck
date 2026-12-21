import type { Part } from './contracts.mjs'
import type { modelStore } from './model-store.mts'

export function createInstaller(store:ReturnType<typeof modelStore>,
  get:(p:Part)=>Promise<Uint8Array<ArrayBuffer>>, test:()=>Promise<boolean>,
  progress:(remaining:number)=>void=()=>{}) {
  let transferred = 0
  let running = false
  return {
    get transferred(){return transferred},
    async install(signal?:AbortSignal) {
      if (running) throw Error('Installation in progress')
      running = true
      const start = performance.now()
      try {
        await store.begin()
        const todo = await store.missing()
        let remaining = todo.reduce((n,p)=>n+p.size,0)
        for (const p of todo) {
          signal?.throwIfAborted()
          const data = await get(p)
          transferred += data.length
          await store.stage(p,data)
          progress(remaining-=p.size)
        }
        signal?.throwIfAborted()
        if (!await test()) throw Error('Model failed local test')
        signal?.throwIfAborted()
        await store.activate()
        return performance.now()-start
      } finally { running=false }
    }
  }
}

export async function preflight(backend:string,remaining:number) {
  if (!isSecureContext || !crypto.subtle || !globalThis.Worker || !globalThis.indexedDB)
    throw Error('Open in a secure browser with workers and local storage enabled.')
  if (backend==='webgpu') {
    const gpu = (navigator as Navigator & {gpu?:{requestAdapter():Promise<unknown>}}).gpu
    if (!await gpu?.requestAdapter()) throw Error('WebGPU unavailable. Try WASM or another device.')
  } else if (!globalThis.WebAssembly) throw Error('WASM unavailable. Try another device.')
  const {quota,usage} = await navigator.storage.estimate()
  if (quota!==undefined && usage!==undefined && quota-usage<remaining)
    throw Error('Estimated free space is too low. Free storage or clear partial files.')
}
