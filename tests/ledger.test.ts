import { strict as assert } from 'node:assert'
import * as fc from 'fast-check'
import { expect, test } from 'vitest'
import { Ledger, money, localDate, type Change } from '../src/domain/index.ts'

const setup = [
  { type: 'account', id: 'a', mode: 'manual' },
  { type: 'category', id: 'one', name: 'Food' },
  { type: 'category', id: 'two', name: 'Taxi' },
] as const
const row = (id: string, minor: number, account = 'a') => ({
  type: 'add', id, account, status: 'recorded', posted: '2020-02-29', amount: money(minor),
} as const)
const split = (a: number, b: number) => [
  { category: 'one', minor: a }, { category: 'two', minor: b },
]

test('10,000 edits, signed splits, predictions, currencies and reversals', async () => {
  await fc.assert(fc.property(
    fc.integer({ min: 1, max: 1_000_000_000 }),
    fc.integer({ min: 1, max: 1_000_000_000 }),
    fc.integer({ min: 1, max: 1_000_000_000 }),
    fc.constantFrom(-1, 1),
    (initial, left, right, sign) => {
      const total = sign * (left + right)
      const before = [...setup, row('p', sign * initial),
        { ...row('forecast', -sign * initial), status: 'predicted' }] as const
      const edit = { type: 'edit', id: 'p', posted: '2024-01-01', amount: money(total),
        splits: split(sign * left, sign * right) } as const
      const edited = [...before, edit]
      assert.equal(new Ledger(before).totals().net, sign * initial)
      const book = new Ledger(edited)
      assert.equal(book.totals().net, total)
      assert.equal(book.entry('p').splits.reduce((n, x) => n + x.minor, 0), total)
      assert.throws(() => new Ledger([...before, { ...edit,
        splits: split(sign * left, sign * (right + 1)) }]), /split/)
      assert.throws(() => new Ledger([...edited, { ...row('foreign', initial),
        amount: money(initial, 'JPY', 0) }]).totals(), /currency/)
      const reversed = new Ledger([...edited, { type: 'reverse', id: 'r', original: 'p', posted: '2024-01-02' }])
      assert.deepEqual(reversed.entry('r').splits, split(-sign * left, -sign * right))
      assert.deepEqual(reversed.totals(), { net: 0, income: 0, spending: 0, currency: 'SGD', scale: 2 })
    }), { numRuns: 10_000, seed: 20261222 })
})

test('calendar dates, precision bounds and unsupported units fail closed', () => {
  for (const invalid of ['1900-02-29', '2026-04-31', '2025-13-01', '0000-01-01', '2024-2-1', '2026-01-01Z'])
    expect(() => localDate(invalid)).toThrow()
  expect(localDate('2000-02-29')).toBe('2000-02-29')
  for (const n of [Infinity, NaN, 0.1, 2 ** 53]) expect(() => money(n)).toThrow()
  expect(() => money(10, 'SGD', 0)).toThrow()
  expect(() => money(10, 'xx', 2)).toThrow()
  expect(() => new Ledger([...setup, row('x', Number.MAX_SAFE_INTEGER), row('y', 1)]).totals()).toThrow()
  for (const splits of [split(-2, 12), split(0, 10), split(3.5, 6.5), [split(10, 1)[0]!]])
    expect(() => new Ledger([...setup, { ...row('p', 10), splits }])).toThrow()
})

test.each(['manual', 'statement', 'hybrid'] as const)('%s history and current entries', mode => {
  const changes: Change[] = [{ type: 'account', id: 'a', mode }, row('old', -100),
    { ...row('today', 200), posted: '2026-12-22' },
    { type: 'edit', id: 'old', posted: '2019-12-31', amount: money(-99) }]
  const ledger = new Ledger(changes)
  expect(ledger.entry('old').posted).toBe('2019-12-31')
  expect(ledger.totals()).toMatchObject({ income: 200, spending: 99, net: 101 })
  const reversed: Change[] = [...changes, { type: 'reverse', id: 'r', original: 'old', posted: '2026-12-22' }]
  expect(new Ledger(reversed).totals().spending).toBe(0)
  for (const id of ['r', 'old']) {
    expect(() => new Ledger([...reversed, { type: 'edit', id, amount: money(1), posted: '2020-01-01' }])).toThrow()
    expect(() => new Ledger([...reversed, { type: 'reverse', id: 'rr', original: id, posted: '2026-12-22' }])).toThrow()
  }
})

test('links transfer and repayment evidence, retaining identical purchases with distinct source IDs', () => {
  const purchase = { ...row('p', -8000), source: 'line5' }
  const changes: Change[] = [...setup, { type: 'account', id: 'b', mode: 'hybrid' },
    row('out', -100000), row('in', 100000, 'b'), row('pay', -50000), row('card', 50000, 'b'),
    { type: 'link', left: 'out', right: 'in' }, { type: 'link', left: 'card', right: 'pay' },
    purchase, { ...purchase, id: 'repeat' }]
  const book = new Ledger(changes)
  expect(book.totals()).toMatchObject({ spending: 8000, income: 0 })
  expect(book.entry('out').linked).toBe('in')
  expect(book.entry('in').amount.minor).toBe(100000)
  expect(new Ledger([...changes, { ...purchase, id: 'q', source: 'line6' }]).totals().spending).toBe(16000)
  expect(() => new Ledger([...changes, { type: 'link', left: 'p', right: 'in' }])).toThrow()
  expect(() => new Ledger([...changes, { ...purchase, id: 'other', amount: money(-1) }])).toThrow()
})

test('keeps foreign original, flags missing settlement, checks scale and reverses both amounts', () => {
  const foreign = { ...row('fx', -100), amount: money(-100, 'USD', 2) }
  const pending = new Ledger([...setup, foreign])
  expect(pending.missingSettlements()).toEqual(['fx'])
  expect(pending.totals('USD', 2).spending).toBe(100)
  expect(() => pending.totals('USD', 3)).toThrow()
  const paid = [...setup, { ...foreign, settled: money(-133) }] as const
  expect(new Ledger(paid).totals().spending).toBe(133)
  const reversed = new Ledger([...paid, { type: 'reverse', original: 'fx', id: 'r', posted: '2021-03-01' }])
  expect(reversed.entry('r').amount.minor).toBe(100)
  expect(reversed.totals().net).toBe(0)
})

test('replays cannot steal a different source ID or another row’s identity', () => {
  const first = { ...row('x', -123), source: '1' }
  const second = { ...row('y', -456), source: '2' }
  expect(() => new Ledger([...setup, first, second, { ...first, id: 'y' }])).toThrow()
})

test('editing foreign posting dates preserves original and settled units, repricing requires settlement', () => {
  const foreign = { ...row('fx', 100), amount: money(100, 'USD', 2), settled: money(135) }
  const edit = { type: 'edit', id: 'fx', posted: '2023-03-11', amount: foreign.amount } as const
  expect(new Ledger([...setup, foreign, edit]).totals().income).toBe(135)
  expect(() => new Ledger([...setup, foreign, { ...edit, amount: money(101, 'USD', 2) }])).toThrow()
  expect(new Ledger([...setup, foreign, { ...edit, amount: money(101, 'USD', 2), settled: money(136) }])
    .totals().income).toBe(136)
})

test('rejects unmatched transfer legs, predicted reversals and invalid currency metadata', () => {
  const base = [...setup, { type: 'account', id: 'b', mode: 'manual' }, row('x', -100)] as const
  for (const other of [row('y', 100), row('y', 101, 'b'), { ...row('y', 100, 'b'), status: 'predicted' },
    { ...row('y', 100, 'b'), amount: money(100, 'USD', 2) }] as const)
    expect(() => new Ledger([...base, other, { type: 'link', left: 'x', right: 'y' }])).toThrow()
  expect(() => new Ledger([...base, { ...row('y', 100), status: 'predicted' },
    { type: 'reverse', id: 'r', original: 'y', posted: '2024-01-01' }])).toThrow()
  expect(() => new Ledger([...base, { ...row('z', 100), amount: { minor: 100 } } as Change])).toThrow()
})
