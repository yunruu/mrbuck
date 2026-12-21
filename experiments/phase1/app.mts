import { compare, type Run, type Sample } from './evidence.mts'
import { bounded, digest, validate, type Inventory } from './contracts.mjs'
import { modelStore, openStore, controls } from './model-store.mts'
import { createInstaller, preflight } from './install.mts'
import { runBatches, runKnownAnswer, type Job } from './inference.mts'
import { measureStorage,requestPersistence,decode } from './probes.mts'
import { createPairing } from './pairing.mts'

const el=(id:string)=>document.getElementById(id)!
const field=(id:string)=>el(id) as HTMLInputElement
const show=(id:string,value:string)=>{el(id).textContent=value}
const log=(value:unknown)=>{field('results').value+=JSON.stringify(value)+'\n'}
const action=(id:string,task:()=>unknown,target='status')=>{
  el(id).onclick=async()=>{try {await task()} catch(e){show(target,(e as Error).message)}}
}
const status=(s:string)=>show('status',s)
const control=async()=>controls(await openStore('controls'))
action('seed',async()=>{await (await control()).seed(); show('record','Seeded')})
action('read',async()=>show('record',(await (await control()).read()).record))
action('backup',async()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([(await (await control()).read()).backup]))
  a.download='synthetic-backup.txt'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
})
for(const mode of ['correct','retry','cancel'] as const)
  action(mode,async()=>show('probe',mode+' '+await decode(mode)),'probe')
action('estimate',async()=>show('probe',JSON.stringify(await measureStorage())),'probe')
action('persist',async()=>show('probe','Persistence '+String(await requestPersistence())),'probe')
let pair:ReturnType<typeof createPairing>|undefined
function newPair(){
  pair?.cancel()
  return pair=createPairing(s=>{
    field('local').value=field('peer').value=''
    show('pair',s)
  })
}
action('offer',async()=>{const p=newPair();const text=await p.offer();if(p===pair)field('local').value=text},'pair')
action('answer',async()=>{
  const s=field('peer').value
  field('peer').value=''
  const p=newPair();const text=await p.answer(s);if(p===pair)field('local').value=text
},'pair')
action('accept',async()=>{
  const s=field('peer').value
  field('peer').value=''
  await pair?.accept(s)
},'pair')
function resetPair(){
  pair?.cancel()
  pair=undefined
  field('peer').value=field('local').value=''
}
action('close',resetPair)
addEventListener('pagehide',resetPair)

type Manifest=Inventory & {variants:Record<string,string>,versions:Record<string,string>}
async function init() {
  const db=await openStore('models')
  const bytes=await (await fetch('/manifest.json')).arrayBuffer()
  if(await digest(bytes)!=='__MANIFEST_HASH__') throw Error('Rebuild assets before setup.')
  const manifest:Manifest=JSON.parse(new TextDecoder().decode(bytes))
  validate(manifest)
  const registration=await navigator.serviceWorker.register('/sw.mjs',{type:'module'})
  registration.update().catch(()=>{})
  await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>{
    setTimeout(()=>reject(Error('Offline setup failed. Check space, verify runtime assets and reload.')),45000)
  })])
  show('offline','Offline shell ready')
  log({browser:navigator.userAgent,revision:manifest.revision,versions:manifest.versions})
  let abort=new AbortController()
  let fault=''
  let busy=false
  const runs=new Map<string,Run>()
  const received=new Map<string,number>()
  const selection=()=>{
    const variant=field('variant').value as Job['variant']
    const backend=field('backend').value as Job['backend']
    const files=manifest.files.filter(f=>!f.path.startsWith('onnx/')||f.path===manifest.variants[variant])
    const build="lab-v3-__MANIFEST_HASH__"
    const job={variant,backend,build,revision:manifest.revision,files,batches:false}
    return {job,store:modelStore(db,manifest.revision,variant,files,backend,build)}
  }
  let refreshId=0
  async function refresh(){
    const id=++refreshId
    field("run").disabled=true
    const {job,store}=selection()
    const remaining=await store.remaining()
    const ready=await store.active() && !remaining
    if(id!==refreshId)return remaining
    el('repair').hidden=!(localStorage.getItem(job.variant) && !ready)
    show('size',store.total+' bytes total · '+remaining+' bytes remaining · '+(ready?'Verified':'Setup needed'))
    field('run').disabled=!ready
    return remaining
  }
  async function perform(batches:boolean) {
    if(busy)return
    busy=true
    ++refreshId
    const {job,store}=selection()
    const {variant,backend}=job
    const ids=['variant','backend','clear','install','run','loss','fix','quota','corrupt']
    for(const id of ids)field(id).disabled=true
    abort=new AbortController()
    const signal=abort.signal
    let count=0
    const installer=createInstaller(store,async p=>{
      if(fault==='quota' && count++===1) throw new DOMException('Simulated quota','QuotaExceededError')
      const r=await fetch('/parts/'+p.hash,{signal})
      if(!r.ok)throw Error('Download interrupted')
      const data=await bounded(r,p.size)
      if(fault==='corrupt')data[0]^=1
      return data
    },()=>runKnownAnswer(job,signal,status),n=>status(n+' bytes remaining'))
    try {
      status('Checking storage and compatibility')
      show('detail','')
      await preflight(backend,await store.remaining())
      const before=await measureStorage()
      if(batches){
        const sample=await runBatches(job,signal,status) as Sample
        runs.set(variant+backend,{variant,backend,sample,installed:store.total,transfer:received.get(variant)})
        show('comparison',compare([...runs.values()]))
        log({variant,backend,sample})
        status('Five batches finished. Review results.')
      }else{
        const setupMs=await installer.install(signal)
        localStorage.setItem(variant,'verified')
        log({variant,backend,setupMs,installed:store.total,before,after:await measureStorage()})
        status('Local test passed')
      }
    }catch(e){
      const error=e as Error
      show('detail',error.name+' '+error.message.slice(0,240))
      status(error.name==='QuotaExceededError'?'Storage full. Free space or clear partial files.':
        error.message.includes('integrity')?'Damaged download rejected. Resume to retry.':
        error.name==='AbortError'?'Stopped. Resume when ready.':
        'Could not finish. Check storage and connection or try a different backend. See technical details.')
    }finally{
      if(!batches)received.set(variant,(received.get(variant)??0)+installer.transferred)
      log({variant,backend,receivedPayloadBytes:installer.transferred,syntheticFault:fault})
      fault=''
      try { await refresh() } finally {
        for(const id of ids)if(id!=='run')field(id).disabled=false
        busy=false
      }
    }
  }
  for(const id of ['variant','backend']){
    const select=field(id)
    const saved=localStorage.getItem('selected-'+id)
    if(saved && [...(el(id) as HTMLSelectElement).options].some(o=>o.value===saved))select.value=saved
    select.onchange=()=>{
      localStorage.setItem('selected-'+id,select.value)
      status('')
      void refresh()
    }
  }
  for(const id of ['install','fix'])action(id,()=>perform(false))
  action('run',()=>perform(true))
  action('stop',()=>abort.abort())
  for(const id of ['quota','corrupt'])action(id,()=>{fault=id;status('Armed '+id+' for next install')})
  for(const id of ['clear','loss'])action(id,async()=>{
    const {store,job}=selection()
    received.delete(job.variant)
    if(id==='loss')await store.removeModel()
    else await store.purgePartial()
    await refresh()
    log({operation:id,storage:await measureStorage()})
  })
  await refresh()
}
init().catch(e=>show('offline','Setup unavailable. Check secure origin and prepared assets. '+e.message))
