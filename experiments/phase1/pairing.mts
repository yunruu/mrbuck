export function direct(local?:string,remote?:string) {
  if (![local,remote].every(type=>type && ['host','srflx','prflx'].includes(type)))
    throw Error('Direct path unconfirmed. No relay permitted.')
  return [local,remote]
}
export function parse(text:string,type:'offer'|'answer'):RTCSessionDescriptionInit {
  if(text.length>65536) throw Error('Description too long')
  const desc = JSON.parse(text)
  if(desc.type!==type || typeof desc.sdp!=='string' || !desc.sdp.startsWith('v=0') ||
     !/^m=application /m.test(desc.sdp) || /^m=(?!application )|\btyp\s+relay\b/im.test(desc.sdp))
    throw Error('Invalid direct data channel description')
  return {type,sdp:desc.sdp}
}
async function inspect(pc:RTCPeerConnection) {
  const stats = await pc.getStats()
  let pair
  for(const item of stats.values()) {
    if(item.type==='transport' && item.selectedCandidatePairId)
      pair = stats.get(item.selectedCandidatePairId)
  }
  return direct(stats.get(pair?.localCandidateId)?.candidateType,stats.get(pair?.remoteCandidateId)?.candidateType)
}

export function createPairing(report:(s:string)=>void) {
  const pc = new RTCPeerConnection({iceServers:[]})
  let channel:RTCDataChannel|undefined, stopped=false
  const timer = setTimeout(()=>close('Timed out. No direct connection. Relay disabled.'),90000)
  function close(result:string) {
    if(stopped) return
    stopped=true
    clearTimeout(timer)
    channel?.close()
    pc.close()
    report(result)
  }
  const fail = ()=>close('Direct connection failed or unverified. Relay disabled.')
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed') fail()}
  function wire(dc:RTCDataChannel,initiator:boolean) {
    if(channel || dc.label!=='probe') {dc.close();fail();return}
    channel=dc
    const nonce = crypto.randomUUID()
    let sent=''
    let proof=''
    dc.onclose=()=>proof?close(proof):fail()
    dc.onerror=fail
    dc.onopen=async()=>{
      try {
        const transport = pc.sctp?.transport.iceTransport
        transport?.addEventListener('selectedcandidatepairchange',()=>inspect(pc).catch(fail))
        await inspect(pc)
        if(initiator) dc.send(nonce)
      } catch {fail()}
    }
    dc.onmessage=async({data})=>{
      try {
        const types=await inspect(pc)
        if(!initiator && sent && data==='ack:'+sent){
          proof='Direct echo confirmed '+types.join('/')
          dc.close()
          return
        }
        if(typeof data!=='string' || !/^[a-f0-9-]{36}$/.test(data)) return fail()
        if(initiator) {
          if(data!==nonce) return fail()
          proof='Direct echo verified '+types.join('/')
          dc.send('ack:'+nonce)
        } else {
          if(sent)return fail()
          sent=data
          dc.send(data)
        }
      } catch {fail()}
    }
  }
  pc.ondatachannel=e=>wire(e.channel,false)
  async function gather() {
    const end=performance.now()+10000
    while(pc.iceGatheringState!=='complete') {
      if(stopped || performance.now()>end) throw Error('ICE gathering failed')
      await new Promise(resolve=>setTimeout(resolve,50))
    }
    return JSON.stringify(pc.localDescription)
  }
  async function guard<T>(work:()=>Promise<T>) {
    try{return await work()}catch{fail();throw Error('Check the local pairing description.')}
  }
  return {
    offer:()=>guard(async()=>{
      wire(pc.createDataChannel('probe'),true)
      await pc.setLocalDescription(await pc.createOffer())
      return gather()
    }),
    answer:(s:string)=>guard(async()=>{
      await pc.setRemoteDescription(parse(s,'offer'))
      await pc.setLocalDescription(await pc.createAnswer())
      return gather()
    }),
    accept:(s:string)=>guard(()=>pc.setRemoteDescription(parse(s,'answer'))),
    cancel:()=>close('Cancelled')
  }
}
