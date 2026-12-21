import test from 'node:test'
import assert from 'node:assert/strict'
import {direct,parse} from '../pairing.mts'
test('reject missing or relay proof and untrusted descriptions',()=>{
  for (const type of ['relay',undefined,'unknown']) assert.throws(()=>direct('host',type))
  assert.deepEqual(direct('host','srflx'),['host','srflx'])
  for(const s of ['{}','x'.repeat(65537),JSON.stringify({type:'offer',sdp:'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=candidate:x typ relay'})])
    assert.throws(()=>parse(s,'offer'))
})
