// Shared by the browser and the ephemeral rendezvous. No generic message forwarding.
export const roomPath=/^\/pair\/[a-f0-9]{64}$/
const lines=[
  /^v=0$/, /^o=- \d+ \d+ IN IP[46] [0-9a-f.:]+$/i, /^s=-$/, /^t=0 0$/,
  /^a=group:BUNDLE [\w-]+$/, /^a=(?:extmap-allow-mixed|end-of-candidates|sendrecv)$/,
  /^a=msid-semantic: WMS ?$/, /^c=IN IP[46] [0-9a-f.:]+$/i,
  /^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel$/,
  /^a=mid:[\w-]+$/, /^a=setup:(?:active|passive|actpass)$/,
  /^a=(?:sctp-port|max-message-size):\d+$/, /^a=ice-options:trickle(?: renomination)?$/,
  /^a=ice-(?:ufrag|pwd):[\w+/=-]{4,256}$/,
  /^a=fingerprint:sha-256 (?:[a-f0-9]{2}:){31}[a-f0-9]{2}$/i,
  /^a=candidate:[a-z0-9+/]+ 1 (?:udp|tcp) \d+ (?:[0-9a-f.:]+|[\w-]+\.local) \d+ typ (?:host|srflx|prflx)(?: raddr [0-9a-f.:]+ rport \d+)?(?: tcptype (?:active|passive|so))?(?: generation \d+)?(?: ufrag [\w+/=-]+)?(?: network-id \d+)?(?: network-cost \d+)?$/i,
]
export type Setup=['offer'|'answer',string,string]
export function parseSetup(text:string):Setup{
  if(typeof text!=='string' || text.length>32768) throw Error('Oversized setup')
  const value=JSON.parse(text)
  if(!Array.isArray(value) || value.length!==3 || !['offer','answer'].includes(value[0]) ||
    typeof value[1]!=='string' || typeof value[2]!=='string' || !/^[0-9a-f]{64}$/.test(value[2])) throw Error('Bad setup')
  const rows=value[1].split('\r\n')
  if(rows.pop()!=='' || rows[0]!=='v=0' || rows.filter(x=>x.startsWith('m=')).length!==1 ||
    rows.filter(x=>x.startsWith('a=fingerprint:')).length!==1 ||
    !rows.every(x=>x.length<=512 && lines.some(pattern=>pattern.test(x)))) throw Error('Unsupported SDP')
  return value as Setup
}
