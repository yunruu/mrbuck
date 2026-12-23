import { expect, test } from 'vitest'
import * as fc from 'fast-check'
import { allocate } from '../src/domain/planning/goals.ts'

const first = { id:'House', target:10001, saved:1, due:'2027-02', priority:1 }
test('priority, deadlines, manual reservations and infeasibility', () => {
  const trip = { ...first, id:'Trip', priority:2 }
  const initial = allocate('2027-01',8000,[trip,first])
  expect(initial.rows[1]).toMatchObject({id:'Trip',monthly:3000,shortfall:4000,projected:'2027-04'})
  expect(allocate('2027-01',8000,[trip,{...first,due:'2027-04'}]).remaining).toBe(500)
  expect(allocate('2027-01',8000,[{...trip,reserve:6000},first]).rows[0]?.monthly).toBe(2000)
  expect(allocate('2027-01',8000,[{...trip,reserve:8001},first]).deficit).toBe(1)
  expect(allocate('2027-01',8000,[{...first,due:'2026-12'}]).rows[0]?.shortfall).toBe(10000)
  expect(() => allocate('2027-01',8000,[first,first])).toThrow()
})

test('1,000 generated scenarios conserve funds and honour reservations or report infeasibility', () => {
  fc.assert(fc.property(fc.nat(500000), fc.array(fc.record({
    target:fc.integer({min:1,max:100000}), priority:fc.nat(20), saved:fc.nat(10000),
    reserve:fc.option(fc.nat(100000),{nil:null}),
  }),{minLength:1,maxLength:20}), (available,items) => {
    const goals = items.map(({reserve,...g},i) => ({...g,id:String(i),due:'2027-06',
      ...(reserve === null ? {} : {reserve:Math.min(reserve,Math.max(0,g.target-g.saved))})}))
    const result = allocate('2027-01',available,goals)
    const required = goals.reduce((sum,g) => sum+(g.reserve ?? 0),0)
    expect(result.deficit).toBe(Math.max(required-available,0))
    if (!result.deficit) {
      expect(result.remaining).toBeGreaterThanOrEqual(0)
      expect(result.rows.reduce((n,r) => n+r.monthly,result.remaining)).toBe(available)
      for (const r of result.rows) {
        const g = goals[Number(r.id)]!
        if (g.reserve !== undefined) expect(r.monthly).toBe(g.reserve)
        expect(r.shortfall).toBe(Math.max(0,g.target-g.saved-6*r.monthly))
      }
    }
  }),{numRuns:1000,seed:20261223})
})
