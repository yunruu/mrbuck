import { digest, validate, type Inventory } from './contracts.mjs'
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
const db=await openStore('models')
const control=controls(await openStore('controls'))
action('seed',async()=>{await control.seed(); show('record','Seeded')})
action('read',async()=>show('record',(await control.read()).record))
action('backup',async()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([(await control.read()).backup]))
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
action('offer',async()=>{field('local').value=await newPair().offer()},'pair')
action('answer',async()=>{
  const s=field('peer').value
  field('peer').value=''
  field('local').value=await newPair().answer(s)
},'pair')
action('accept',async()=>{
  const s=field('peer').value
  field('peer').value=''
  await pair?.accept(s)
},'pair')
action('close',()=>pair?.cancel())
addEventListener('pagehide',()=>pair?.cancel())

type Manifest=Inventory & {variants:Record<string,string>,versions:Record<string,string>}
async function init() {
  const bytes=await (await fetch('/manifest.json')).arrayBuffer()
  if(await digest(bytes)!=='__MANIFEST_HASH__') throw Error('Rebuild assets before setup.')
  const manifest:Manifest=JSON.parse(new TextDecoder().decode(bytes))
  validate(manifest)
  const registration=await navigator.serviceWorker.register('/sw.mjs',{type:'module'})
  registration.update().catch(()=>{})
  await navigator.serviceWorker.ready
  show('offline','Offline shell ready')
  log({browser:navigator.userAgent,revision:manifest.revision,versions:manifest.versions})
  let abort=new AbortController()
  let fault=''
  let busy=false
  const selection=()=>{
    const variant=field('variant').value as Job['variant']
    const backend=field('backend').value as Job['backend']
    const files=manifest.files.filter(f=>!f.path.startsWith('onnx/')||f.path===manifest.variants[variant])
    const job={variant,backend,revision:manifest.revision,files,batches:false}
    return {job,store:modelStore(db,manifest.revision,variant,files)}
  }
  async function refresh(){
    const {job,store}=selection()
    const remaining=await store.remaining()
    const ready=await store.active() && !remaining
    el('repair').hidden=!(localStorage.getItem(job.variant) && !ready)
    show('size',store.total+' bytes total · '+remaining+' bytes remaining · '+(ready?'Verified':'Setup needed'))
    field('run').disabled=!ready
    return remaining
  }
  async function perform(batches:boolean) {
    if(busy)return
    busy=true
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
      const data=new Uint8Array(await r.arrayBuffer())
      if(fault==='corrupt')data[0]^=1
      return data
    },()=>runKnownAnswer(job,signal,status),n=>status(n+' bytes remaining'))
    try {
      status('Checking storage and compatibility')
      show('detail','')
      await preflight(backend,await store.remaining())
      const before=await measureStorage()
      if(batches){
        const sample=await runBatches(job,signal,status)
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
      log({variant,backend,receivedPayloadBytes:installer.transferred,syntheticFault:fault})
      fault=''
      for(const id of ids)field(id).disabled=false
      busy=false
      await refresh()
    }
  }
  field('variant').onchange=()=>{status('');void refresh()}
  for(const id of ['install','fix'])action(id,()=>perform(false))
  action('run',()=>perform(true))
  action('stop',()=>abort.abort())
  for(const id of ['quota','corrupt'])action(id,()=>{fault=id;status('Armed '+id+' for next install')})
  for(const id of ['clear','loss'])action(id,async()=>{
    const {store}=selection()
    if(id==='loss')await store.removeModel()
    else await store.purgePartial()
    await refresh()
    log({operation:id,storage:await measureStorage()})
  })
  await refresh()
}
init().catch(e=>show('offline','Setup unavailable. Check secure origin and prepared assets. '+e.message))
