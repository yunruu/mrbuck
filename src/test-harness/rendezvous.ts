import { WebSocketServer, type WebSocket } from 'ws'
import type { Plugin, ViteDevServer, PreviewServer } from 'vite'
import { parseSetup, roomPath } from '../adapters/replication/setup.ts'

export function rendezvous():Plugin{
  function install({httpServer:server}:ViteDevServer|PreviewServer){
    if(!server) return
    const sockets=new WebSocketServer({noServer:true,maxPayload:32768,perMessageDeflate:false})
    const rooms=new Map<string,Set<WebSocket>>()
    server.on('upgrade',(req,socket,head)=>{
      const url=req.url??''
      if(!url.startsWith('/pair/')) return
      if(!roomPath.test(url) || !['https://','http://'].some(prefix=>req.headers.origin===prefix+req.headers.host)
        || (rooms.get(url)?.size??0)>=2 || rooms.size>=100 && !rooms.has(url)){
        socket.destroy()
        return
      }
      sockets.handleUpgrade(req,socket,head,ws=>{
        const room=rooms.get(url)??new Set<WebSocket>()
        rooms.set(url,room)
        room.add(ws)
        const timer=setTimeout(()=>ws.terminate(),120000)
        const close=()=>{
          clearTimeout(timer)
          room.delete(ws)
          if(rooms.get(url)===room) rooms.delete(url)
          for(const remote of room) remote.close()
        }
        ws.on('error',()=>ws.terminate()).on('close',close)
        let sent=false
        ws.on('message',(data,binary)=>{
          try{
            if(sent || binary || room.size!==2) throw Error()
            const setup=parseSetup(data.toString())
            sent=true
            for(const remote of room) if(remote!==ws) remote.send(JSON.stringify(setup))
          } catch { ws.terminate() }
        })
        if(room.size===2) for(const remote of room) remote.send('ready')
      })
    })
    server.on('close',()=>{for(const ws of sockets.clients) ws.terminate(); sockets.close()})
  }
  return {name:'local-pair-setup',configureServer:install,configurePreviewServer:install}
}
