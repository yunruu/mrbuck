import { VaultService, SystemClock, LibsodiumCryptoEngine, DexieVaultStorage } from '../index.ts'
import { openPlanning } from '../adapters/storage/planning-vault.ts'
import { LedgerVault } from '../adapters/storage/ledger-vault.ts'
import { money } from '../domain/values.ts'
import { operationId } from '../domain/replication.ts'
import { openReplica, limit, type Review } from '../adapters/replication/replica.ts'
import { startReplication } from '../adapters/replication/session.ts'

const el=(id:string)=>document.getElementById(id)!
const status=(s:string)=>{el('syncStatus').textContent=s}
const canvas=el('syncQR') as HTMLCanvasElement
const peers=el('peers') as HTMLSelectElement
const vault=new VaultService({storage:new DexieVaultStorage('mrbuck-synthetic-sync'),crypto:new LibsodiumCryptoEngine(),clock:new SystemClock()})
const book=new LedgerVault(vault)
const month='2027-01'
const start=el('syncStart')
function action(id:string,run:()=>Promise<void>){
  const button=el(id) as HTMLButtonElement
  button.onclick=async()=>{
    button.disabled=true
    try { await run() } catch {status('Action failed. Check the selected device, storage and pending changes.')}
    finally {button.disabled=false}
  }
}
function upload(id:string,run:(file:File)=>Promise<void>){
  const input=el(id) as HTMLInputElement
  input.onchange=async()=>{
    const file=input.files?.[0]
    input.value=''
    if(file) try { await run(file) } catch {status('Invalid, expired or untrusted file. No changes applied.')}
  }
}
function resetQR(){
  canvas.hidden=true
  canvas.width=0
  el('compare').hidden=true
  el('syncCode').textContent=''
}
async function draw(raw:string){
  const rows=(await import('qr')).default(raw,'raw')
  if(!vault.isUnlocked()) return
  canvas.width=canvas.height=(rows.length+8)*6
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='white'; ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle='black'
  rows.forEach((row,y)=>row.forEach((on,x)=>{ if(on) ctx.fillRect((x+4)*6,(y+4)*6,6,6) }))
  canvas.hidden=false
}
async function scan(file:File){
  if(file.size>12000000 || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw Error()
  const image=await createImageBitmap(file)
  try {
    if(image.width*image.height>24000000) throw Error()
    const box=document.createElement('canvas')
    const scale=Math.min(1,1600/Math.max(image.width,image.height))
    box.width=image.width*scale; box.height=image.height*scale
    const ctx=box.getContext('2d')!
    ctx.drawImage(image,0,0,box.width,box.height)
    return (await import('qr/decode.js')).default(ctx.getImageData(0,0,box.width,box.height))
  } finally {image.close()}
}
async function view(){
  const ledger=await book.read()
  const plan=await openPlanning(vault,month)
  const snapshot=plan.view()
  plan.cancel()
  el('syncView').textContent=JSON.stringify({records:ledger.entries(),dashboard:ledger.totals(),
    plan:snapshot.current?.plan,categories:ledger.categories(),reassess:snapshot.reassess},null,2)
}
action('syncStart',async()=>{
  // Fixed credential is deliberately limited to this isolated synthetic test database.
  const passphrase='synthetic-device-replication-only'
  await vault.init()
  if(await vault.isInitialized()) await vault.unlockWithPassphrase(passphrase)
  else await vault.setupVault({passphrase})
  const r=await openReplica(vault)
  let decision:((v:boolean)=>void)|undefined
  let expiry:ReturnType<typeof setTimeout>|undefined
  function refresh(){
    const value=peers.value
    peers.replaceChildren(...r.peers().map(p=>{
      const label=p.revoked?'revoked':p.last?new Date(p.last).toLocaleString():'no receipt'
      const option=new Option(p.id.slice(0,12)+' · '+label,p.id)
      option.disabled=p.revoked
      return option
    }))
    if(r.peers().some(p=>p.id===value && !p.revoked)) peers.value=value
  }
  const forward=el('acceptForward') as HTMLInputElement
  function clearReview(){
    for(const name of ['syncApply','forward','dismiss']) el(name).hidden=true
    forward.checked=false
    el('choices').replaceChildren()
    el('syncReview').textContent=''
    ;(el('syncApply') as HTMLButtonElement).onclick=null
  }
  function display(peer:string,review:Review,apply:(discard:string[],forwarded:boolean)=>Promise<void>){
    if(!el('syncApply').hidden){
      status('Newer changes are waiting. Finish or dismiss the open review and reconnect.')
      return
    }
    el('dismiss').hidden=false
    el('forward').hidden=!review.forwarded.length
    const {incoming,conflicts}=review
    el('syncReview').textContent=JSON.stringify({peer,incoming,conflicts,forwarded:review.forwarded},null,2)
    const choices=el('choices')
    choices.replaceChildren()
    const selects=conflicts.map(c=>{
      const select=document.createElement('select')
      select.add(new Option('Choose which batch to keep',''))
      for(const id of c.choices){
        const op=incoming.find(o=>operationId(o)===id)
        select.add(new Option(op?JSON.stringify(op.command):'Keep local '+c.fact,id))
      }
      choices.append(select)
      return select
    })
    el('syncApply').hidden=!incoming.length
    action('syncApply',async()=>{
      if(selects.some(s=>!s.value)) throw Error()
      await apply(conflicts.flatMap((c,i)=>c.choices.filter(k=>k!==selects[i]!.value)),forward.checked)
      clearReview()
      await view()
    })
  }
  let dropped=0
  const session=startReplication(vault,r,{
    status(s){status(s);refresh()},
    confirm(code){
      el('compare').hidden=false
      el('syncCode').textContent=code
      return new Promise<boolean>(resolve=>{decision=resolve})
    },
    connected(){
      if(dropped){
        const ms=Math.round(performance.now()-dropped)
        el('samples').textContent+=ms+' '
        dropped=0
      }
      resetQR()
      refresh()
      el('syncCount').textContent=String(Number(el('syncCount').textContent)+1)
    },
    review:display,
  },document.querySelector<HTMLMetaElement>('[name=stun]')?.content || undefined)
  action('dismiss',async()=>{clearReview();session.drop()})
  action('syncInvite',async()=>{
    resetQR()
    clearTimeout(expiry)
    await draw(session.pair())
    expiry=setTimeout(resetQR,120000)
  })
  upload('syncScan',async file=>{session.pair(await scan(file))})
  action('syncApprove',async()=>{decision?.(true); resetQR()})
  action('decline',async()=>{decision?.(false);resetQR()})
  action('syncDrop',async()=>{dropped=performance.now();session.drop()})
  action('revoke',async()=>{
    try { await r.revoke(peers.value); clearReview(); refresh(); status('Device revoked. Existing copies remain.') }
    catch { status('Revocation was not saved. Keep this vault open, free space and retry revocation.') }
  })
  action('syncExport',async()=>{
    const file=await r.exportFile(peers.value)
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([file]))
    link.download='transfer.mrbuck'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  })
  upload('syncImport',async file=>{
    if(file.size>limit+40) throw Error()
    const peer=peers.value
    const review=await r.importFile(peer,new Uint8Array(await file.arrayBuffer()))
    display(peer,review,async (discard,accepted)=>{await review.apply(true,discard,accepted)})
    refresh()
  })
  async function expense(){
    const ledger=await book.read()
    await book.commit(ledger.revision,[{type:'add',account:'bank',id:crypto.randomUUID(),
      status:'recorded',posted:month+'-05',amount:money(-500)}],true)
  }
  action('syncSeed',async()=>{
    await book.commit(0,[{type:'account',id:'bank',mode:'manual'},
      {type:'category',id:'tea',name:'PRIVATE_TEA_78423'}],true)
    await expense()
    const p=await openPlanning(vault,month)
    p.propose({incomes:[{id:'salary',kind:'fixed',status:'estimated',amount:400000}],
      commitments:[],goals:[],budgets:[{id:'tea',amount:10000,roll:true}]})
    await p.approve(true)
    await view()
  })
  action('syncEdit',async()=>{await expense(); await view()})
  const assets=el('assets') as HTMLInputElement
  let job:AbortController|undefined
  action('syncAI',async()=>{
    const notice=el('syncNotice')
    el('model').hidden=false
    if(!assets.files?.length){
      notice.textContent='Install the local model by selecting all six pinned files, then use AI again.'
      return
    }
    const session=await openPlanning(vault,month)
    const {current,reassess}=session.view()
    session.cancel()
    if(!current || reassess){ notice.textContent='Review the current plan first.';return }
    const {explanationRequest,describe}=await import('../domain/advice.ts')
    const request=explanationRequest(current.plan)
    if(!request) return
    const {infer}=await import('../adapters/intelligence/session.ts')
    job=new AbortController()
    try {
      const result=await infer([...assets.files],[[request]],job.signal,s=>{notice.textContent=s})
      const topic=result.results[0]?.answers[0]
      notice.textContent=topic?describe(current.plan,topic):'No reliable local explanation.'
    } catch { notice.textContent='Check local model files and WebGPU support.' }
    finally {job=undefined}
  })
  action('lock',async()=>vault.lock())
  const dispose=vault.onLock(()=>{
    clearTimeout(expiry)
    decision?.(false)
    job?.abort()
    assets.value=''
    clearReview()
    el('syncView').textContent=''
    resetQR()
    dispose()
    location.reload()
  })
  window.addEventListener('pagehide',()=>vault.lock(),{once:true})
  await view()
  refresh()
  start.hidden=true
  el('lock').hidden=false
  document.querySelector('main')!.hidden=false
  status('Ready. Both devices must be open and unlocked.')
})
