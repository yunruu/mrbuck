import { expect, test } from 'vitest'
import { parseSetup } from '../src/adapters/replication/setup.ts'
import { parseInvite, checkPath, checkPin } from '../src/adapters/replication/direct.ts'
const key='a'.repeat(64)
const sdp='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=fingerprint:sha-256 '+('AB:'.repeat(31))+'AB\r\na=candidate:1 1 udp 1234 127.0.0.1 2211 typ host\r\n'
test('setup allows only data-channel negotiation and direct candidates',()=>{
  const wire=(s:string)=>JSON.stringify(['offer',s,key])
  expect(parseSetup(wire(sdp))[1]).toBe(sdp)
  for(const text of [wire(sdp.replace('host','relay')),wire(sdp+'a=merchant:SECRET\r\n'),
    wire(sdp+'m=audio 0\r\n'),JSON.stringify(['answer',sdp,key,{}]),'x'.repeat(33000),'{}']){
    expect(()=>parseSetup(text)).toThrow()
  }
  for(const type of ['relay',undefined,'unknown']) {
    expect(()=>checkPath(type,'host')).toThrow()
    expect(()=>checkPath('srflx',type)).toThrow()
  }
  checkPath('prflx','host')
})
test('fresh invite, pinned identity and expiry fail closed before data release',()=>{
  const code=(expires:number)=>JSON.stringify([1,key,'b'.repeat(64),expires])
  expect(()=>parseInvite(code(Date.now()-1))).toThrow()
  expect(()=>parseInvite(code(Date.now()+300000))).toThrow()
  const invite=parseInvite(code(Date.now()+10000))
  expect(()=>checkPin(invite.id,'c'.repeat(64),invite.expires)).toThrow()
  expect(()=>checkPin(invite.id,key,Date.now()-1)).toThrow()
  checkPin(invite.id,key,invite.expires)
})

test('hibernating room rejects opaque data, repeated setup, expired attachments and other origins',async()=>{
  const {Rendezvous,default:worker}=await import('../src/adapters/replication/worker.ts')
  const socket=()=>{
    const frames:string[]=[]
    let state={until:Date.now()+1500,sent:false}
    return {
      frames,readyState:1,deserializeAttachment:()=>state,
      serializeAttachment(s:typeof state){state=s},
      close(){this.readyState=3},send(text:string){frames.push(text)},
    }
  }
  for(const trial of ['valid','expired','opaque','binary']){
    const a=socket(),b=socket()
    const room=new Rendezvous({getWebSockets:()=>[a,b]} as never)
    const frame=JSON.stringify(['offer',sdp,key])
    if(trial==='expired') a.serializeAttachment({until:Date.now()-1,sent:false})
    room.webSocketMessage(a as never,trial==='opaque'?'{"records":[]}':trial==='binary'?new ArrayBuffer(7):frame)
    room.webSocketMessage(a as never,frame)
    expect(b.frames).toEqual(trial==='valid'?[frame]:[])
    expect(a.readyState).toBe(3)
  }
  const req=new Request('https://localhost/pair/'+key,{headers:{Origin:'https://another.invalid',Upgrade:'websocket'}})
  expect((await worker.fetch(req as never,{APP_ORIGIN:'https://localhost',ROOMS:{} as never})).status).toBe(403)
})

test('late Worker closure does not terminate a replacement room',async()=>{
  const {Rendezvous}=await import('../src/adapters/replication/worker.ts')
  const ended:string[]=[]
  const socket=(generation:string)=>({deserializeAttachment:()=>({generation}),close:()=>ended.push(generation)})
  const room=new Rendezvous({getWebSockets:()=>[socket('new'),socket('old')]} as never)
  room.webSocketClose(socket('old') as never)
  expect(ended).toEqual(['old'])
})
