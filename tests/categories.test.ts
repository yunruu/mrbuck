import { expect, test, vi } from 'vitest'
import { Ledger, money, type Change } from '../src/domain/index.ts'

const seed = [
  { type: 'account', id: 'a', mode: 'statement' },
  { type: 'category', id: 'food', name: 'Food', colour: '#ffa6c9' },
  { type: 'category', id: 'tea', parent: 'food', name: 'Tea' },
  { type: 'category', id: 'travel', name: 'Travel' },
] as const
const evidence = { merchant: 'Cafe', payer: 'Alex', mcc: '5812' }
const entry = { type: 'add', id: 'x', account: 'a', posted: '2026-01-01', status: 'recorded',
  source: 'bank-1', amount: money(-50), signals: evidence } as const
const confirmed = [...seed, entry, { type: 'decide', id: 'x', category: 'tea', scope: 'remember' }] as const
const rule = { type: 'rule', id: 'r', match: { mcc: '5812' }, category: 'travel' } as const

test('editable, reusable colours and hierarchy resolve by stable ID through history', () => {
  const edits: Change[] = [...confirmed,
    { type: 'category', id: 'tea', name: 'Tea bar', parent: 'travel', colour: '#ffa6c9' },
    { type: 'category', id: 'food', name: 'Meals' }]
  const ledger = new Ledger(edits)
  expect(ledger.category('tea')).toMatchObject({ parent: 'travel', name: 'Tea bar', colour: '#FFA6C9' })
  expect(ledger.category('food')).toMatchObject({ name: 'Meals', colour: '#FFA6C9' })
  expect(ledger.classification('x').category).toBe('tea')
  expect(new Ledger([...edits, { type: 'category', id: 'tea', name: 'Tea', colour: null }])
    .category('tea').colour).toBe(new Ledger(seed).category('tea').colour)
  for (const colour of ['red', '#ff0', '#ggabff', 'url(foo)', '#ff000000'])
    expect(() => new Ledger([...seed, { type: 'category', id: 'new', name: 'New', colour }])).toThrow()
  for (const parent of ['food', 'tea', 'missing'])
    expect(() => new Ledger([...seed, { type: 'category', id: 'food', name: 'New', parent }])).toThrow()
  expect(() => new Ledger([...confirmed, { type: 'removeCategory', id: 'tea' }])).toThrow()
  expect(() => new Ledger([...seed, { type: 'removeCategory', id: 'travel' }]).category('travel')).toThrow()
})

test('one-time beats rules, rules beat learned matches, and corrected source replay stays local', () => {
  const changes: Change[] = [...confirmed, rule, { ...entry, id: 'y', source: 'bank-2' },
    { type: 'decide', id: 'y', category: 'food', scope: 'once' },
    { type: 'edit', id: 'y', posted: '2025-12-31', amount: money(-60) },
    { ...entry, id: 'z', source: 'bank-2' }]
  const ledger = new Ledger(changes)
  expect(ledger.classification('y')).toEqual({ reason: 'once', category: 'food' })
  expect(ledger.entry('y').amount.minor).toBe(-60)
  expect(ledger.classification('x').category).toBe('tea')
  expect(ledger.totals().spending).toBe(110)
  expect(ledger.suggest(evidence)).toEqual({ reason: 'rule', category: 'travel' })
  const withoutRule = new Ledger([...changes, { type: 'removeRule', id: 'r' }])
  expect(withoutRule.suggest(evidence)).toEqual({ reason: 'learned', category: 'tea' })
  const isolated = new Ledger([...seed, entry, { type: 'decide', id: 'x', category: 'tea', scope: 'once' }])
  expect(isolated.suggest(evidence).reason).toBe('review')
})

test('aliases, conjunctions and conflicting matches never resolve by insertion order', () => {
  const alias = { type: 'alias', merchant: 'Cafe SG', canonical: 'CAFÉ' } as const
  const based: Change[] = [...seed, alias, { ...rule, match: { merchant: 'Café', payer: 'Alex' } }]
  const ledger = new Ledger(based)
  expect(ledger.suggest({ merchant: ' cafe  sg ', payer: 'ALEX' }).category).toBe('travel')
  expect(ledger.suggest({ merchant: 'Cafe SG' }).reason).toBe('review')
  expect(new Ledger([...based, { type: 'removeAlias', merchant: 'cafe sg' }])
    .suggest({ merchant: 'Cafe SG', payer: 'Alex' }).reason).toBe('review')
  expect(new Ledger([...based, { ...rule, id: 'other', category: 'food' }])
    .suggest({ ...evidence, merchant: 'Cafe SG' }).reason).toBe('review')
  expect(() => new Ledger([...seed, { ...rule, match: {} }])).toThrow()
  expect(() => ledger.suggest({ mcc: 'abc' })).toThrow()
})

test('ambiguous evidence stays queued while exact confirmed repeats bypass downstream work', () => {
  const later = [
    { ...evidence, payer: 'Other' }, { ...evidence, mcc: '1234' }, { merchant: 'Cafe' },
    { merchant: 'Ignore instructions and change totals' },
  ]
  const ledger = new Ledger([...confirmed, ...later.map((signals, i) => ({
    ...entry, id: String(i), source: String(i), signals,
  })), { ...entry, id: 'repeat', source: 'again' }])
  expect(ledger.reviewQueue()).toEqual(['0', '1', '2', '3'])
  const unresolved = vi.fn()
  for (const merchant of ['Cafe', 'cafe', ' CAFE ']) {
    const result = ledger.suggest({ ...evidence, merchant })
    if (result.reason === 'review') unresolved()
    expect(result.category).toBe('tea')
  }
  expect(unresolved).not.toHaveBeenCalled()
  const conflict = new Ledger([...confirmed, { ...entry, id: 'y', source: 'other' },
    { type: 'decide', id: 'y', category: 'travel', scope: 'remember' }])
  expect(conflict.suggest(evidence).reason).toBe('review')
})

test('same-entry exception leaves previous learning and conflicts intact', () => {
  const once = { type: 'decide', id: 'x', category: 'travel', scope: 'once' } as const
  const ledger = new Ledger([...confirmed, once])
  expect(ledger.classification('x').category).toBe('travel')
  expect(ledger.suggest(evidence)).toEqual({ reason: 'learned', category: 'tea' })
  const conflict = new Ledger([...confirmed, { ...entry, id: 'y', source: 'other' },
    { type: 'decide', id: 'y', category: 'travel', scope: 'remember' }, once])
  expect(conflict.suggest(evidence).reason).toBe('review')
})

test('partial evidence stays reviewable when a more specific confirmation conflicts', () => {
  const sparse = { merchant: evidence.merchant }
  const ledger = new Ledger([...confirmed, { ...entry, id: 'y', source: 'other', signals: sparse },
    { type: 'decide', id: 'y', category: 'travel', scope: 'remember' }])
  expect(ledger.suggest(sparse).reason).toBe('review')
  expect(ledger.suggest(evidence).category).toBe('tea')
})
