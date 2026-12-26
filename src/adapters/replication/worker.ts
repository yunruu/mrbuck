// Optional same-origin Worker entry point. No bindings to financial storage or the app.
import type * as CF from '@cloudflare/workers-types'
import { parseSetup, roomPath } from './setup.ts'

declare const WebSocketPair:typeof CF.WebSocketPair
declare const Response:typeof CF.Response
type Attachment={until:number;sent:boolean;generation:string}
type Environment={ROOMS:CF.DurableObjectNamespace;APP_ORIGIN:string}

export default {
  async fetch(request:CF.Request,env:Environment){
    const url=new URL(request.url)
    if(url.protocol!=='https:' || url.origin!==env.APP_ORIGIN || request.headers.get('Origin')!==url.origin ||
      url.search || !roomPath.test(url.pathname) || request.method!=='GET' ||
      request.headers.get('Upgrade')?.toLowerCase()!=='websocket') return new Response(null,{status:403})
    return env.ROOMS.get(env.ROOMS.idFromName(url.pathname)).fetch(request)
  },
}

export class Rendezvous {
  constructor(private state:CF.DurableObjectState){}
  private active(){
    return this.state.getWebSockets().filter(ws=>{
      const {until}=ws.deserializeAttachment() as Attachment
      if(Date.now()<until && ws.readyState===1) return true
      ws.close(1000)
      return false
    })
  }
  async fetch(){
    const waiting=this.active()
    if(waiting.length>=2) return new Response(null,{status:429})
    const pair=new WebSocketPair()
    const server=pair[1]
    this.state.acceptWebSocket(server)
    const earlier=waiting[0]?.deserializeAttachment() as Attachment|undefined
    server.serializeAttachment({until:earlier?.until??Date.now()+120000,sent:false,
      generation:earlier?.generation??crypto.randomUUID()})
    if(waiting.length===1){
      server.send('ready')
      waiting[0]!.send('ready')
    }
    return new Response(null,{status:101,webSocket:pair[0]})
  }
  webSocketMessage(ws:CF.WebSocket,message:string|ArrayBuffer){
    const sockets=this.active()
    const attachment=ws.deserializeAttachment() as Attachment
    try {
      if(!sockets.includes(ws) || sockets.length!==2 || attachment.sent || typeof message!=='string') throw Error()
      const setup=parseSetup(message)
      ws.serializeAttachment({...attachment,sent:true})
      sockets.find(other=>other!==ws)!.send(JSON.stringify(setup))
    } catch {ws.close(1008)}
  }
  webSocketClose(ws:CF.WebSocket){
    const {generation}=ws.deserializeAttachment() as Attachment
    for(const other of this.state.getWebSockets()){
      const session=other.deserializeAttachment() as Attachment
      if(other!==ws && generation===session.generation) other.close(1000)
    }
  }
  webSocketError(ws:CF.WebSocket){ ws.close(1011) }
}
