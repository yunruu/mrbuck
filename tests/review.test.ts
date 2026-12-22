import { expect, test } from 'vitest'
import { Ledger, money, type Change } from '../src/domain/index.ts'
import { preview, type Statement } from '../src/domain/ingestion/review.ts'

export function file(account:string, digit:string, ...lines:string[]):Statement {
  return { account, digest:digit.repeat(64), rows:[['DBS'],
    ['Transaction Date','Reference','Debit Amount','Credit Amount','Currency'],
    ...lines.map(line => line.split(','))] }
}
const month = '2026-01'
const tea = '15/01/2026,Tea,80,,SGD'
const files = [file('main','a','15/01/2026,Transfer,1000,,SGD','15/01/2026,Card payment,500,,SGD',tea,'TOTAL,1580,0'),
  file('savings','b','15/01/2026,Inward,,1000,SGD'),
  file('card','c','15/01/2026,Payment,,500,SGD')]
const base:Change[] = [{type:'category',id:'food',name:'Food'}]

test('preview, pair and undo reviewed movements, exact repeat, and apply only remembered corrections later', () => {
  const ledger = new Ledger(base)
  const draft = preview(ledger,month,files)
  expect(draft.ready).toBe(false)
  const [out,pay,buy,into,card] = draft.rows
  expect(pay?.matches[0]?.kind).toBe('repayment')
  const approved = preview(ledger,month,files,new Map([
    [out!.id,{target:into!.id}],[pay!.id,{target:card!.id}],
    [buy!.id,{category:'food',remember:true,alias:'Tea shop'}],
  ]))
  expect(approved.ready).toBe(true)
  expect(approved.counts).toEqual({added:5,matched:2,skipped:0})
  const history = base.concat(approved.changes)
  const saved = new Ledger(history)
  expect(saved.totals()).toMatchObject({income:0,spending:8000})
  expect(saved.entries()).toHaveLength(5)
  const repeat = preview(saved,month,files)
  expect(repeat.changes).toHaveLength(0)
  expect(repeat.counts.skipped).toBe(5)
  const later = preview(saved,'2026-02',[file('main','d',tea.replace('/01/','/02/'))])
  expect(later.rows[0]?.classification).toEqual({category:'food',reason:'learned'})
  const undo = new Ledger([...history,{type:'unlink',left:pay!.id,right:card!.id}])
  expect(undo.totals()).toMatchObject({income:50000,spending:58000})
  expect(() => new Ledger([...history,{type:'unlink',left:pay!.id,right:into!.id}])).toThrow()
})

test('manual and overlap decisions, reimport, detach and retain two identical purchases', () => {
  const start:Change[] = [{type:'account',mode:'hybrid',id:'a'},
    {type:'add',id:'m',account:'a',posted:'2026-01-15',status:'recorded',signals:{merchant:'Tea'},amount:money(-8000)}]
  const ledger = new Ledger(start)
  const pair = [file('a','b',tea,tea)]
  const [a,b] = preview(ledger,month,pair).rows
  expect(a?.matches[0]?.kind).toBe('manual')
  const choices = new Map([[a!.id,{target:'m'}],[b!.id,{keep:true}]])
  const result = preview(ledger,month,pair,choices)
  expect(result.ready).toBe(true)
  const history = start.concat(result.changes)
  const saved = new Ledger(history)
  expect(saved.totals().spending).toBe(16000)
  expect(preview(saved,month,pair).counts.skipped).toBe(2)
  const overlap = [file('a','c',tea)]
  const first = preview(saved,month,overlap)
  expect(first.ready).toBe(false)
  expect(first.rows[0]?.matches.some(m => m.kind === 'overlap')).toBe(true)
  const match = preview(saved,month,overlap,new Map([[first.rows[0]!.id,{target:b!.id}]]))
  expect(new Ledger(history.concat(match.changes)).totals().spending).toBe(16000)
  const detached = new Ledger([...history,{type:'detach',account:'a',source:a!.source}])
  expect(preview(detached,month,pair).ready).toBe(false)
})

test('controls, correction, unresolved exclusions, duplicates in selection and posted month', () => {
  const ledger = new Ledger()
  const wrong = [file('a','d',tea,'TOTAL,90,0')]
  const draft = preview(ledger,month,wrong)
  expect(draft.ready).toBe(false)
  const id = draft.rows[0]!.id
  expect(preview(ledger,month,wrong,new Map([[id,{exclude:true}]])).ready).toBe(false)
  const fixed = preview(ledger,month,wrong,new Map([[id,{amount:money(-9000)}]]))
  expect(fixed.ready).toBe(true)
  expect(new Ledger(fixed.changes).entries()[0]?.amount.minor).toBe(-9000)
  expect(preview(ledger,'2026-02',[file('a','b',tea)]).ready).toBe(false)
  expect(() => preview(ledger,month,wrong.concat(wrong))).toThrow()
})
