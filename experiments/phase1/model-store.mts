import { digest, type Asset, type Part } from './contracts.mjs'

type Bytes = Uint8Array<ArrayBuffer>
type DB = {
  get(key:string):Promise<Bytes|undefined>
  put(key:string,value:Bytes):Promise<void>
  remove(key:string):Promise<void>
}
export async function openStore(name:string):Promise<DB> {
  const db = await new Promise<IDBDatabase>((resolve,reject)=>{
    const request = indexedDB.open(name,1)
    request.onupgradeneeded = ()=>request.result.createObjectStore('items')
    request.onsuccess = ()=>resolve(request.result)
    request.onerror = ()=>reject(request.error)
  })
  db.onversionchange = ()=>db.close()
  function run<T>(mode:IDBTransactionMode, operation:(s:IDBObjectStore)=>IDBRequest<T>) {
    return new Promise<T>((resolve,reject)=>{
      const tx = db.transaction('items',mode)
      const req = operation(tx.objectStore('items'))
      tx.oncomplete = ()=>resolve(req.result)
      tx.onabort = ()=>reject(tx.error)
    })
  }
  return {
    get:key=>run('readonly',s=>s.get(key)),
    put:async(key,value)=>{await run('readwrite',s=>s.put(value,key))},
    remove:key=>run('readwrite',s=>s.delete(key))
  }
}

export function modelStore(db:DB,revision:string,variant:string,files:Asset[],backend="wasm",build="test") {
  const prefix = revision+'/'+variant+'/'
  const parts = [...new Map(files.flatMap(f=>f.parts).map(p=>[p.hash,p])).values()]
  const key = prefix+'active/'+backend
  const active = async()=> new TextDecoder().decode(await db.get(key))===build
  async function invalidate() {
    for (const b of ['wasm','webgpu']) await db.remove(prefix+'active/'+b)
  }
  async function valid(p:Part,data?:Bytes) {
    return data?.length===p.size && await digest(data)===p.hash
  }
  async function read(p:Part) {
    const data = await db.get(prefix+p.hash)
    if (await valid(p,data)) return data
    await invalidate()
    if (data) await db.remove(prefix+p.hash)
  }
  async function missing() {
    const result:Part[] = []
    for (const p of parts) if (!await read(p)) result.push(p)
    return result
  }
  async function readAsset(path:string) {
    const file = files.find(f=>f.path===path)
    if (!file) throw Error('Unknown asset')
    const result = new Uint8Array(file.size)
    for (const p of file.parts) {
      const bytes = await read(p)
      if (!bytes) throw Error('Missing or damaged model part')
      result.set(bytes,p.offset)
    }
    if (await digest(result)!==file.hash) throw Error('File integrity failure')
    return result
  }
  async function removeModel() {
    await invalidate()
    for (const p of parts) await db.remove(prefix+p.hash)
  }
  return {
    readAsset,missing,active,removeModel,
    total:parts.reduce((n,p)=>n+p.size,0),
    remaining:async()=>(await missing()).reduce((n,p)=>n+p.size,0),
    stage:async(p:Part,data:Bytes)=>{
      if (!parts.includes(p) || !await valid(p,data)) throw Error('Download integrity check failed')
      await db.put(prefix+p.hash,data)
    },
    begin:async()=>db.remove(key),
    activate:async()=>db.put(key,new TextEncoder().encode(build)),
    purgePartial:async()=>{if ((await missing()).length || (!await db.get(prefix+"active/wasm") && !await db.get(prefix+"active/webgpu"))) await removeModel()}
  }
}

export function controls(db:DB) {
  const encoder = new TextEncoder()
  return {
    async seed(){
      await db.put('record',encoder.encode('synthetic-record'))
      await db.put('backup',encoder.encode('synthetic-backup'))
    },
    async read(){
      const record = await db.get('record')
      const backup = await db.get('backup')
      if (!record || !backup) throw Error('Seed the synthetic controls first')
      return {record:new TextDecoder().decode(record),backup}
    }
  }
}
