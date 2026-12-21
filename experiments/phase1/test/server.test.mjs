import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start } from '../server.mjs'
test('loopback serves only allowlisted resources', async t => {
  const server = await start(0)
  t.after(()=>server.close())
  const get = p => fetch('http://127.0.0.1:'+server.address().port+p)
  for (const p of ['/.git/config','/model.json','/.local/key.pem','/parts/unknown','/../package.json'])
    assert.equal((await get(p)).status,404)
  const r = await get('/contracts.mjs')
  assert.match(r.headers.get('content-security-policy'),/connect-src 'self'/)
  assert.equal(r.status,200)
})
