import sodium from 'libsodium-wrappers-sumo'
import { deviceKey } from '../../domain/replication.ts'
import { requireValid as check } from '../../domain/values.ts'
import { parseSetup } from './setup.ts'
import type { Replica } from './replica.ts'

type Invite={id:string;secret:string;expires:number}
export function invite(replica:Replica){
  return JSON.stringify([1,replica.id,sodium.to_hex(sodium.randombytes_buf(32)),Date.now()+120000])
}
export function parseInvite(raw:string):Invite{
  check(raw.length<256,'Invalid code')
  const parts=JSON.parse(raw)
  check(Array.isArray(parts) && parts.length===4 && parts[0]===1,'Invalid code')
  const [,id,secret,expires]=parts
  check(deviceKey(id) && deviceKey(secret) && Number.isSafeInteger(expires) &&
    expires>Date.now() && expires<=Date.now()+120000,'Expired or malformed invitation')
  return {id,secret,expires}
}
export function checkPin(expected:string|undefined,peer:string,expires:number){
  check(deviceKey(peer) && (!expected || expected===peer) && Date.now()<expires,'Changed or expired identity')
}
export function checkPath(local:unknown,remote:unknown){
  const direct=(t:unknown)=>t==='host'||t==='srflx'||t==='prflx'
  check(direct(local) && direct(remote),'Direct path unavailable')
}
async function selected(pc:RTCPeerConnection){
  const ice=pc.sctp?.transport.iceTransport
  const pair=ice?.getSelectedCandidatePair?.()
  if(pair?.local && pair.remote) return checkPath(pair.local.type,pair.remote.type)
  const stats=await pc.getStats()
  const transport=Array.from(stats.values()).find(s=>s.type==='transport' && s.selectedCandidatePairId)
  const current=stats.get(transport?.selectedCandidatePairId)
  checkPath(stats.get(current?.localCandidateId)?.candidateType,stats.get(current?.remoteCandidateId)?.candidateType)
}

export type Link={
  peer:string
  close:()=>void
  send:(frame:string)=>Promise<void>
  receive:(message:string)=>Promise<void>
}
type Options={
  replica:Replica
  target:Invite|string
  stun?:string
  confirm:(code:string,peer:string)=>Promise<boolean>
  connected:(link:Link)=>Promise<void>
  ended:()=>void
}
const equal=(a:string,b:string)=>deviceKey(a) && sodium.memcmp(sodium.from_hex(a),sodium.from_hex(b))

export function connect({replica:r,target,stun,confirm,connected,ended}:Options){
  check(isSecureContext && (location.protocol==='https:' || ['localhost','127.0.0.1','[::1]'].includes(location.hostname)),
    'A secure local origin is required')
  const qr=typeof target==='string'?undefined:target
  const expected=typeof target==='string'?target:target.id===r.id?undefined:target.id
  const first=qr?!expected:r.id<expected!
  const expires=qr?.expires??Infinity
  if(expected) r.allow(expected,!!qr)
  if(stun) check(/^stun:[a-z0-9.-]+:\d{1,5}$/i.test(stun),'STUN only')
  const secret=qr?sodium.from_hex(qr.secret):r.secret(expected!)
  const mac=(...data:unknown[])=>sodium.to_hex(sodium.crypto_generichash(32,JSON.stringify(data),secret))
  const room=mac('setup-v1',qr?.expires??Math.floor(Date.now()/300000))
  const ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/pair/'+room)
  const pc=new RTCPeerConnection({iceServers:stun?[{urls:stun}]:[]})
  const dc=pc.createDataChannel('mrbuck-v1',{negotiated:true,id:0,ordered:true})
  let closed=false,ready=false,started=false,negotiated=false
  let offer='',answer='',peer='',transcript='',approved=false
  const challenge=sodium.to_hex(sodium.randombytes_buf(32))
  const timer=setTimeout(close,qr?Math.max(0,expires-Date.now()):18000)
  function close(){
    if(closed) return
    closed=true
    clearTimeout(timer)
    sodium.memzero(secret)
    ws.close(); dc.close(); pc.close()
    ended()
  }
  function live(){
    check(!closed && (ready || Date.now()<expires),'Connection ended')
    if(peer) r.allow(peer,!ready && !!qr)
  }
  pc.onconnectionstatechange=()=>{
    if(['failed','disconnected','closed'].includes(pc.connectionState)) close()
  }
  dc.onclose=dc.onerror=close
  ws.onerror=close
  ws.onclose=()=>{if(!negotiated) close()}
  async function publish(){
    await pc.setLocalDescription()
    if(pc.iceGatheringState!=='complete') await new Promise<void>(resolve=>{
      pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete') resolve()}
    })
    live()
    const {type,sdp}=pc.localDescription!
    if(first) offer=sdp
    else answer=sdp
    const frame=JSON.stringify([type,sdp,mac(room,type,offer,answer)])
    parseSetup(frame)
    ws.send(frame)
    if(!first) negotiated=true
  }
  async function setup(text:string){
    live()
    if(!started && text==='ready'){
      started=true
      if(first) await publish()
      return
    }
    check(started && !negotiated,'Unexpected setup')
    const [type,sdp,tag]=parseSetup(text)
    check(type===(first?'answer':'offer'),'Wrong role')
    if(first) answer=sdp
    else offer=sdp
    check(equal(tag,mac(room,type,offer,answer)),'Invalid negotiation')
    if(first) negotiated=true
    await pc.setRemoteDescription({type,sdp})
    if(!first) await publish()
  }
  let queue=Promise.resolve()
  ws.onmessage=e=>{ queue=queue.then(()=>setup(e.data)).catch(close) }

  async function path(){
    await selected(pc)
    live()
    check(dc.readyState==='open','Disconnected')
  }
  const sendControl=(...values:unknown[])=>{live();dc.send(JSON.stringify(values))}
  dc.onopen=()=>{
    ws.close()
    const ice=pc.sctp?.transport.iceTransport
    ice?.addEventListener('selectedcandidatepairchange',()=>void path().catch(close))
    void path().then(()=>sendControl('hello',r.id,challenge)).catch(close)
  }
  const link:Link={
    get peer(){return peer},close,
    async send(frame){
      check(ready && frame.length<=16384,'Not authenticated or oversized')
      while(dc.bufferedAmount>262144){
        live()
        await new Promise(resolve=>setTimeout(resolve,10))
      }
      await path()
      dc.send(frame)
    },
    async receive(){throw Error('Unexpected data')},
  }
  async function receive(text:string){
    live()
    check(typeof text==='string' && text.length<=16384,'Bad frame')
    if(ready) return link.receive(text)
    const args=JSON.parse(text)
    check(Array.isArray(args),'Bad proof')
    const [type,value,nonce]=args
    if(!peer){
      check(type==='hello' && deviceKey(nonce) && args.length===3,'Expected challenge')
      checkPin(expected,value,expires)
      r.allow(value,!!qr)
      peer=value
      transcript=JSON.stringify(['mrbuck/1',room,offer,answer,
        ...(first?[r.id,challenge,peer,nonce]:[peer,nonce,r.id,challenge])])
      sendControl('proof',r.proof(peer,true,transcript))
      return
    }
    if(!approved){
      check(type==='proof' && args.length===2 && equal(value,r.proof(peer,false,transcript)),'Bad channel proof')
      if(qr){
        const code=mac('compare',transcript).slice(0,12).toUpperCase()
        check(await confirm(code,peer),'Pairing declined')
      }
      await path()
      approved=true
      sendControl('approved')
      return
    }
    check(type==='approved' && args.length===1,'Mutual approval required')
    await path()
    if(qr) await r.trust(peer,true)
    live()
    ready=true
    clearTimeout(timer)
    sodium.memzero(secret)
    await connected(link)
  }
  dc.onmessage=e=>{queue=queue.then(()=>receive(e.data)).catch(close)}
  return close
}
