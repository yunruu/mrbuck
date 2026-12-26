import sodium from 'libsodium-wrappers-sumo'
import { deviceKey, vector, type Operation } from '../../domain/replication.ts'
import { requireValid as check } from '../../domain/values.ts'
import type { VaultService } from '../../vault/vault-service.ts'
import { onJournal } from '../storage/ledger-vault.ts'
import { connect, invite, parseInvite, type Link } from './direct.ts'
import { limit, type Replica, type Review } from './replica.ts'

type Hooks={
  confirm:(code:string,peer:string)=>Promise<boolean>
  review:(peer:string,review:Review,apply:(discard:string[],forwarded:boolean)=>Promise<void>)=>void
  status:(status:string)=>void
  connected:()=>void
}
const unavailable='No direct connection. Open and unlock both devices or transfer an encrypted file locally. No relay is used.'

async function exchange(r:Replica,link:Link,hooks:Hooks){
  const {peer}=link
  let remote:Record<string,number>|undefined
  let chunks=''
  let sends=Promise.resolve()
  function send(message:unknown){
    const encoded=sodium.to_base64(sodium.from_string(JSON.stringify(message)))
    check(encoded.length<=limit*4/3+8,'Use a smaller batch')
    sends=sends.then(async()=>{
      for(let i=0;i<encoded.length;i+=12000){
        r.allow(peer)
        await link.send((i+12000<encoded.length?'+':'=')+encoded.slice(i,i+12000))
      }
    })
    return sends
  }
  async function push(){
    if(!remote) return
    const log=await r.snapshot(peer)
    const ops=log.filter(op=>op.sequence>(remote![op.source]??0))
    await send(['changes',ops])
  }
  async function acknowledge(log:Operation[]){
    await send(['receipt',vector(log)])
  }
  link.receive=async frame=>{
    check(/^[+=][A-Za-z0-9+/=_-]+$/.test(frame) && chunks.length+frame.length<=limit*4/3+10,'Bad chunk')
    chunks+=frame.slice(1)
    if(frame[0]==='+') return
    const msg=JSON.parse(sodium.to_string(sodium.from_base64(chunks)))
    chunks=''
    check(Array.isArray(msg),'Invalid exchange')
    const [type,value,revoked]=msg
    if(type==='inventory'||type==='receipt'){
      check(value && typeof value==='object' && !Array.isArray(value) && Object.keys(value).length<=64 &&
        Object.keys(value).every(k=>deviceKey(k) && Number.isSafeInteger(value[k]) && value[k]>0),'Bad vector')
      if(type==='inventory'){
        check(!remote,'Repeated inventory')
        await r.inform(revoked)
        remote=value
        await push()
      } else {
        check(remote,'Early receipt')
        remote=value
        await r.received(peer)
        hooks.status('Peer confirmed durable receipt.')
      }
    } else if(type==='revoke'){
      await r.inform(value)
    } else {
      check(type==='changes' && remote,'Unexpected message')
      const review=await r.review(peer,{version:1,ops:value,revoked:[]})
      if(!review.incoming.length) await acknowledge(await r.snapshot(peer))
      else hooks.review(peer,review,async (discard,forwarded)=>{
        await review.apply(true,discard,forwarded)
        try { await acknowledge(await r.snapshot(peer)) }
        catch { hooks.status('Saved locally. Reconnect to confirm receipt.') }
      })
    }
  }
  await send(['inventory',vector(await r.snapshot(peer)),r.blocked()])
  return {push,notify:()=>send(['revoke',r.blocked()])}
}

export function startReplication(vault:VaultService,r:Replica,hooks:Hooks,stun?:string){
  const links=new Map<string,()=>void>()
  const active=new Map<string,Awaited<ReturnType<typeof exchange>>>()
  const retries=new Map<string,ReturnType<typeof setTimeout>>()
  let stopped=false
  const visible=()=>!stopped && vault.isUnlocked() && !document.hidden
  function start(target:string|ReturnType<typeof parseInvite>,attempt=0){
    const name=typeof target==='string'?target:'pairing'
    if(!visible() || links.has(name)) return
    const close=connect({replica:r,target,...(stun?{stun}:{}),confirm:hooks.confirm,
      async connected(link){
        links.delete(name)
        links.set(link.peer,close)
        hooks.connected()
        hooks.status('Authenticated direct connection.')
        const stream=await exchange(r,link,hooks)
        if(links.get(link.peer)===close) active.set(link.peer,stream)
        attempt=0
      },
      ended(){
        const entry=[...links].find(([,end])=>end===close)
        if(!entry) return
        const [peer]=entry
        links.delete(peer)
        active.delete(peer)
        if(!visible()) return
        hooks.status(unavailable)
        if(peer!=='pairing' && r.peers().some(p=>p.id===peer && !p.revoked)){
          const timer=setTimeout(()=>{
            retries.delete(peer)
            if(visible()) start(peer,attempt+1)
          },Math.min(60000,300*2**attempt)+Math.random()*120)
          retries.set(peer,timer)
        }
      },
    })
    links.set(name,close)
  }
  function pause(){
    for(const retry of retries.values()) clearTimeout(retry)
    retries.clear()
    const pending=[...links.values()]
    active.clear()
    links.clear()
    for(const close of pending) close()
  }
  function resume(){
    if(!visible()) return pause()
    for(const peer of r.peers()) if(!peer.revoked && !retries.has(peer.id)) start(peer.id)
  }
  const onChange=onJournal(vault,()=>{
    for(const [peer,session] of active) setTimeout(()=>void session.push().catch(()=>links.get(peer)?.()),25)
  })
  const revoke=r.onRevoke(()=>{
    for(const key of r.blocked()){
      clearTimeout(retries.get(key))
      retries.delete(key)
      links.get(key)?.()
    }
    for(const [peer,session] of active) void session.notify().catch(()=>links.get(peer)?.())
  })
  const unlock=vault.onLock(stop)
  function stop(){
    stopped=true
    pause()
    revoke(); onChange(); unlock()
    document.removeEventListener('visibilitychange',resume)
    window.removeEventListener('pagehide',stop)
    window.removeEventListener('online',resume)
  }
  document.addEventListener('visibilitychange',resume)
  window.addEventListener('pagehide',stop)
  window.addEventListener('online',resume)
  resume()
  return {
    stop,
    pair(raw=invite(r)){
      const code=parseInvite(raw)
      links.get('pairing')?.()
      start(code)
      return raw
    },
    drop(){ for(const close of [...links.values()]) close() },
  }
}
