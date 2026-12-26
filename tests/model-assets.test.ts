import { createHash } from 'node:crypto'
import { test, expect } from 'vitest'
import { HASH_CHUNK_BYTES, inventory, selectFiles, sha256File, verify } from '../src/adapters/intelligence/assets.ts'
import { infer } from '../src/adapters/intelligence/session.ts'
import { corpus } from './helpers/advice-corpus.ts'

test('reject malformed inventory before loading model or receiving private input', async () => {
  expect(() => selectFiles([])).toThrow()
  const files = inventory.map(p => ({
    name: p.path.split('/').at(-1)!,
    size: p.size,
    slice: (start = 0, end = p.size) => new Blob([new Uint8Array(Math.max(0, end - start))]),
  }) as unknown as File)
  expect(() => selectFiles([...files, files[0]!])).toThrow()
  await expect(verify(files)).rejects.toThrow('Invalid model file')
})

test('chunked SHA-256 matches exact digest while bounding slice reads to chunk size', async () => {
  expect(HASH_CHUNK_BYTES).toBe(4 * 1024 * 1024)
  for (const length of [0, 1, 17, 64, 250]) {
    const payload = Uint8Array.from({ length }, (_, i) => (i * 73 + 19) & 0xff)
    const expected = createHash('sha256').update(payload).digest('hex')
    let maxSlice = 0
    const tracked: Pick<Blob, 'size' | 'slice'> = {
      size: payload.byteLength,
      slice(start = 0, end = payload.byteLength) {
        maxSlice = Math.max(maxSlice, end - start)
        return new Blob([payload.subarray(start, end)])
      },
    }
    expect(await sha256File(tracked, 17)).toBe(expected)
    expect(maxSlice).toBeLessThanOrEqual(17)
  }
  const truncated: Pick<Blob, 'size' | 'slice'> = {
    size: 32,
    slice: () => new Blob([new Uint8Array(4)]),
  }
  await expect(sha256File(truncated, 16)).rejects.toThrow('Invalid model file')
  await expect(sha256File(truncated, 0)).rejects.toThrow('Invalid chunk size')
})

test('reject invalid batches, option counts and aborted signals before spawning worker', async () => {
  const aborted = new AbortController()
  aborted.abort()
  const validReq = { prompt: 'Cafe', options: ['a', 'b'], names: ['Food', 'Travel'] }
  await expect(infer([], [], new AbortController().signal)).rejects.toThrow('Invalid or busy local session')
  await expect(infer([], [[validReq]], aborted.signal)).rejects.toThrow('Invalid or busy local session')
  await expect(infer([], [Array.from({ length: 21 }, () => validReq)], new AbortController().signal))
    .rejects.toThrow('Invalid or busy local session')
  await expect(infer([], [[{ prompt: 'Cafe', options: ['a'], names: ['Food'] }]], new AbortController().signal))
    .rejects.toThrow('Invalid or busy local session')
  await expect(infer([], [[{ prompt: 'Cafe', options: [] }]], new AbortController().signal))
    .rejects.toThrow('Invalid or busy local session')
  await expect(infer([], [[{ prompt: 'Cafe', options: Array.from({ length: 17 }, (_, i) => 'id' + i) }]], new AbortController().signal))
    .rejects.toThrow('Invalid or busy local session')
})

test('300 distinct merchants, disjoint rule and model partitions', () => {
  const { examples } = corpus()
  expect(new Set(examples.map(e => e.merchant.toLowerCase())).size).toBe(300)
  expect(examples.filter(e => e.request)).toHaveLength(240)
  expect(examples.filter(e => e.rule === e.expected)).toHaveLength(60)
  expect(examples.some(e => e.rule && e.request)).toBe(false)
})
