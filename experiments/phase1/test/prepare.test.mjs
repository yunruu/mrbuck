import test from 'node:test'
import assert from 'node:assert/strict'
import { inventory } from '../prepare.mjs'
test('bounded reproducible inventory rejects corrupt source', async () => {
  const bytes = Buffer.alloc(9)
  const a = await inventory('config.json', bytes,4)
  assert.deepEqual(a.parts.map(p=>p.size), [4,4,1])
  assert.deepEqual(a, await inventory('config.json',bytes,4))
  await assert.rejects(inventory('config.json',bytes,4,'0'.repeat(64)))
})
