import sodium from 'libsodium-wrappers-sumo'
import { append, deviceKey, inspect, operationId, union, vector, type Operation } from '../../domain/replication.ts'
import type { Change } from '../../domain/ledger.ts'
import type { Event } from '../../domain/planning/history.ts'
import { fields, requireValid as check } from '../../domain/values.ts'
import type { VaultService } from '../../vault/vault-service.ts'
import { withWriter, changed } from '../storage/ledger-vault.ts'

type Peer={id:string;last:number|null;revoked:boolean}
type Packet={version:1;revoked:string[];ops:Operation[]}
const encode=(value:unknown)=>new TextEncoder().encode(JSON.stringify(value))
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
const journal='mrbuck-replication'
export const limit=16*1024*1024

// Capture approved local suffixes before disclosure. Restores keep history but get a new source.
async function checkpoint(vault:VaultService,id:string){
  const [history,ledger,planning]=await Promise.all([
    vault.getRecord<{version:number;log:Operation[]}>('preference',journal),
    vault.getRecord<{version:number;changes:Change[];ends?:number[]}>('transaction','mrbuck-ledger'),
    vault.getRecord<{version:number;events:Event[]}>('preference','mrbuck-planning'),
  ])
  for(const record of [history,ledger,planning]) check(!record || record.payload.version===1,'Unsupported journal')
  let log=history?.payload.log??[]
  const prior=inspect(log)
  const changes=ledger?.payload.changes??[], events=planning?.payload.events??[]
  let cursor=prior.changes.length
  check(!prior.conflicts.length && same(changes.slice(0,cursor),prior.changes) &&
    same(events.slice(0,prior.events.length),prior.events),'Journal diverged')
  const ends=ledger?.payload.ends??[]
  function capture(end:number){
    check(Number.isSafeInteger(end) && end>=cursor && end<=changes.length,'Invalid batch boundary')
    if(end>cursor) log=append(log,id,{changes:changes.slice(cursor,end)})
    cursor=end
  }
  const advance=(revision:number)=>{
    for(const end of ends) if(end>cursor && end<=revision) capture(end)
    capture(revision)
  }
  for(const event of events.slice(prior.events.length)){
    if(event.type!=='reopen') advance(event.type==='plan'?event.plan.ledgerRevision:event.close.ledgerRevision)
    log=append(log,id,{event})
  }
  advance(changes.length)
  if(log.length!==(history?.payload.log.length??0)){
    check(!inspect(log).conflicts.length,'Review local changes')
    await vault.putRecord('preference',journal,{version:1,log})
  }
  return log
}

const sessions=new WeakMap<VaultService,Promise<Replica>>()
export function openReplica(vault:VaultService):Promise<Replica>{
  const active=sessions.get(vault)
  if(active) return active
  const pending=async()=>{
    if(typeof window!=='undefined'){
      check(navigator.locks && vault.isUnlocked(),'Exclusive vault access required')
      await new Promise<void>((ok,fail)=>{
        void navigator.locks.request('mrbuck-replication-'+vault.getActiveVaultId(),{ifAvailable:true},lock=>{
          if(!lock || !vault.isUnlocked()) throw Error('Vault in use')
          return new Promise<void>(release=>{
            const unwatch=vault.onLock(()=>{unwatch();release()})
            ok()
          })
        }).catch(fail)
      })
    }
    return createReplica(vault)
  }
  const opening=pending()
  sessions.set(vault,opening)
  const clear=vault.onLock(()=>{ sessions.delete(vault); clear() })
  opening.catch(()=>{ if(sessions.get(vault)===opening) sessions.delete(vault); clear() })
  return opening
}
export type Replica=Awaited<ReturnType<typeof createReplica>>
export type Review=Awaited<ReturnType<Replica['review']>>

async function createReplica(vault:VaultService){
  await sodium.ready
  const device=await vault.openDeviceSession()
  const id=sodium.to_hex(device.keys.publicKey)
  const peers:Peer[]=JSON.parse(device.state??'[]')
  const listeners=new Set<()=>void>()
  const stop=vault.onLock(()=>{peers.length=0; listeners.clear(); stop()})
  function allow(peer:string,bootstrap=false){
    device.assertOpen()
    const pin=peers.find(p=>p.id===peer)
    check(deviceKey(peer) && peer!==id && (pin?!pin.revoked:bootstrap),'Unknown or revoked peer')
    return pin
  }
  function key<T>(peer:string,send:boolean,context:string,use:(k:Uint8Array)=>T,bootstrap=false){
    allow(peer,bootstrap)
    const args=[device.keys.publicKey,device.keys.privateKey,sodium.from_hex(peer)] as const
    const keys=id<peer?sodium.crypto_kx_client_session_keys(...args):sodium.crypto_kx_server_session_keys(...args)
    const k=sodium.crypto_generichash(32,'mrbuck/v1/'+context,send?keys.sharedTx:keys.sharedRx)
    try { return use(k) } finally {
      sodium.memzero(k); sodium.memzero(keys.sharedRx); sodium.memzero(keys.sharedTx)
    }
  }
  const pendingPins=new Set<string>()
  let writes=Promise.resolve()
  function save(){
    const result=writes.then(()=>device.save(JSON.stringify(peers)))
    writes=result.catch(()=>{})
    return result
  }
  async function trust(peer:string,approved:boolean){
    check(approved===true && !allow(peer,true) && peers.length<64,'Fresh consent required')
    const pin={id:peer,last:null,revoked:false}
    check(!pendingPins.has(peer) && peers.length+pendingPins.size<64,'Approval in progress or capacity reached')
    pendingPins.add(peer)
    const result=writes.then(async()=>{
      check(!allow(peer,true),'Pin already exists')
      await device.save(JSON.stringify([...peers,pin]))
      if(!peers.some(p=>p.id===peer)) peers.push(pin)
    })
    writes=result.catch(()=>{})
    try {await result} finally {pendingPins.delete(peer)}
    allow(peer)
  }
  async function inform(revoked:string[]){
    device.assertOpen()
    check(Array.isArray(revoked) && revoked.length<=64 && revoked.every(deviceKey),'Invalid revocations')
    const identities=new Set([...peers.map(p=>p.id),...pendingPins,...revoked])
    identities.delete(id)
    check(identities.size<=64,'Device trust capacity reached')
    let changed=false
    for(const target of revoked){
      const pin=peers.find(p=>p.id===target)
      if(target===id || pin?.revoked) continue
      if(pin) pin.revoked=true
      else peers.push({id:target,last:null,revoked:true})
      changed=true
    }
    if(changed) for(const notify of listeners) notify()
    if(revoked.length) await save()
  }
  const blocked=()=>peers.filter(p=>p.revoked).map(p=>p.id)
  // Receiving from several peers must not open overlapping journal writers.
  let reads=Promise.resolve()
  async function snapshot(peer:string){
    allow(peer)
    const read=reads.then(()=>withWriter(vault,()=>checkpoint(vault,id)))
    reads=read.then(()=>{},()=>{})
    const log=await read
    allow(peer)
    return log
  }
  async function review(peer:string,packet:Packet){
    allow(peer)
    fields(packet,['version','revoked','ops'])
    check(packet.version===1 && Array.isArray(packet.ops),'Unsupported packet')
    await inform(packet.revoked)
    const local=await snapshot(peer)
    const merged=union(local,structuredClone(packet.ops))
    const known=new Set(local.map(operationId))
    const incoming=merged.filter(op=>!known.has(operationId(op)))
    check(incoming.every(op=>op.source!==id),'Untrusted local source')
    const forwarded=[...new Set(incoming.map(op=>op.source).filter(source=>source!==peer))]
    const {conflicts}=inspect(merged)
    const apply=async(approved:boolean,discard:string[]=[],acceptForwarded=false)=>{
      allow(peer)
      check(approved===true && incoming.length,'Approval required')
      check(!forwarded.length || acceptForwarded===true,'Review forwarded authors')
      const rejected=new Set(discard)
      check(discard.every(k=>conflicts.some(c=>c.choices.includes(k))) &&
        conflicts.every(c=>c.choices.filter(k=>!rejected.has(k)).length===1),'Choose one version per conflict')
      const log=discard.length?append(merged,id,{reject:[...rejected]}):merged
      const {changes,events,conflicts:remaining}=inspect(log)
      check(!remaining.length,'Unresolved conflict')
      await withWriter(vault,async()=>{
        check(same(local,await checkpoint(vault,id)),'Stale review')
        allow(peer)
        await vault.putRecordsBatch([
          {collection:'transaction',id:'mrbuck-ledger',payload:{version:1,changes,ends:[]}},
          {collection:'preference',id:'mrbuck-planning',payload:{version:1,events}},
          {collection:'preference',id:journal,payload:{version:1,log}},
        ])
      })
      changed(vault,true)
      return vector(log)
    }
    return {incoming:structuredClone(incoming),forwarded:[...forwarded],conflicts:structuredClone(conflicts),apply}
  }
  async function exportFile(peer:string){
    const ops=await snapshot(peer)
    const bytes=encode({version:1,revoked:blocked(),ops})
    check(bytes.length<=limit,'File too large')
    const nonce=sodium.randombytes_buf(24)
    const cipher=key(peer,true,'file',k=>sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(bytes,null,null,nonce,k))
    const file=new Uint8Array(24+cipher.length)
    file.set(nonce); file.set(cipher,24)
    return file
  }
  async function importFile(peer:string,file:Uint8Array){
    check(file.length>40 && file.length<=limit+40,'Invalid file size')
    const bytes=key(peer,false,'file',k=>sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
      null,file.subarray(24),null,file.subarray(0,24),k))
    return review(peer,JSON.parse(sodium.to_string(bytes)))
  }
  return {id,trust,snapshot,review,exportFile,importFile,inform,blocked,
    allow(peer:string,bootstrap=false){ allow(peer,bootstrap) },
    peers:()=>structuredClone(peers),
    async revoke(peer:string){
      check(peers.some(p=>p.id===peer),'Unknown peer')
      await inform([peer])
    },
    onRevoke(fn:()=>void){ listeners.add(fn); return ()=>listeners.delete(fn) },
    async received(peer:string){ const pin=allow(peer)!; pin.last=Date.now(); await save() },
    proof(peer:string,send:boolean,data:string){
      return key(peer,send,'channel',k=>sodium.to_hex(sodium.crypto_generichash(32,data,k)),true)
    },
    secret(peer:string){ return key(peer,id<peer,'setup',k=>k.slice()) },
  }
}
