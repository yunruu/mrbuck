import test from 'node:test'
import assert from 'node:assert/strict'
import { validate, digest } from '../contracts.mjs'

test('manifest rejects offset, size, digest and path drift', async () => {
  const hash = await digest(new Uint8Array([1]))
  const part = { hash, offset: 0, size: 1 }
  const file = { path: 'config.json', hash, size: 1, parts: [part] }
  const check = f => validate({ revision: 'a'.repeat(40), files: [f] })
  check(file)
  for (const bad of [{size:2},{hash:'x'},{path:'../x'},{parts:[{...part,offset:1}]}])
    assert.throws(() => check({...file,...bad}))
})
