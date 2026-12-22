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

test('corrected controls survive later months, and unmatched source collisions fail both ways', () => {
  const source = [file('main','a',tea,tea.replace('/01/','/02/'),'Total Debits,170')]
  const blank = new Ledger()
  const [jan,feb] = preview(blank,month,source).rows
  const choices = new Map([[jan!.id,{amount:money(-9000)}],[feb!.id,{exclude:true}]])
  const saved = preview(blank,month,source,choices)
  const next = preview(new Ledger(saved.changes),'2026-02',source)
  expect(next.ready).toBe(true)
  expect(next.counts).toEqual({added:1,matched:0,skipped:1})
  expect(new Ledger(saved.changes.concat(next.changes)).totals().spending).toBe(17000)
  const manual:Change[] = [{type:'account',mode:'hybrid',id:'main'},
    {type:'add',account:'main',id:'M',posted:'2026-01-15',amount:money(-8000),status:'recorded'}]
  const matched = preview(new Ledger(manual),month,[file('main','a',tea)],new Map([[jan!.id,{target:'M'}]]))
  expect(matched.ready).toBe(true)
  const conflict:Change = {type:'add',account:'main',source:jan!.source,id:'B',posted:'2026-01-15',
    amount:money(-99999),status:'recorded'}
  expect(() => new Ledger([...manual,...matched.changes,conflict])).toThrow()
  expect(() => new Ledger([...manual,conflict,...matched.changes])).toThrow()
})

test('preview validates splits, preserves one-offs and shows same-batch learning', () => {
  const ledger = new Ledger([...base,{type:'category',id:'other',name:'Other'}])
  const source = [file('a','c',tea,tea.replace('15/','25/'),tea.replace('15/','30/'))]
  const [first,second,third] = preview(ledger,month,source).rows
  const splits = [{category:'food',minor:-5000}]
  expect(preview(ledger,month,source,new Map([[first!.id,{splits}]])).ready).toBe(false)
  splits.push({category:'other',minor:-3000})
  const result = preview(ledger,month,source,new Map([
    [first!.id,{category:'food',remember:true,alias:'Cafe'}],
    [second!.id,{splits}],[third!.id,{category:'other'}]]))
  expect(result.ready).toBe(true)
  expect(result.rows[1]?.classification).toEqual({category:'food',reason:'learned'})
  const saved = new Ledger([...base,{type:'category',id:'other',name:'Other'},...result.changes])
  expect(saved.entry(second!.id).splits).toEqual(splits)
  expect(saved.classification(third!.id).reason).toBe('once')
  expect(saved.suggest({merchant:'Tea'}).category).toBe('food')
})

test('correct pairing to an alternate partner, learn only active links and undo', () => {
  const initial = [file('a','1','10/01/2026,Transfer,100,,SGD'),
    file('b','2','10/01/2026,Savings,,100,SGD'), file('c','3','10/01/2026,Reserve,,100,SGD')]
  const [a,b,c] = preview(new Ledger(),month,initial).rows
  const history = preview(new Ledger(),month,initial,new Map([[a!.id,{target:b!.id}],[c!.id,{keep:true}]])).changes
  const later = [file('a','4','10/02/2026,Transfer,100,,SGD'),file('c','5','10/02/2026,Reserve,,100,SGD')]
  const confidence = () => preview(new Ledger(history),'2026-02',later).rows[0]?.matches[0]?.confidence
  expect(confidence()).toBe('medium')
  history.push({type:'unlink',left:a!.id,right:b!.id},{type:'link',left:a!.id,right:c!.id})
  expect(confidence()).toBe('high')
  history.push({type:'unlink',left:a!.id,right:c!.id})
  expect(confidence()).toBe('medium')
})

test('matched FX preserves original and settlement, excludes predictions and rejects unexpected receipt fields', () => {
  const manual:Change[] = [{type:'account',id:'FX',mode:'hybrid'},
    {type:'add',account:'FX',id:'M',amount:money(-1050),posted:'2026-01-01',status:'recorded'},
    {type:'add',account:'FX',id:'P',amount:money(-1050),posted:'2026-01-01',status:'predicted'}]
  const ledger = new Ledger(manual)
  const source = [{account:'FX',digest:'e'.repeat(64),
    rows:[['Date','Shop','Currency','Amount','SGD','Ref'],['2026-01-01','Tea','USD','-8','-10.50','R1']],
    mapping:{header:0,date:0,merchant:1,currency:2,amount:3,settled:4,reference:5}}]
  const first = preview(ledger,month,source).rows[0]!
  expect(first.matches.map(match => match.target)).toEqual(['M'])
  const result = preview(ledger,month,source,new Map([[first.id,{target:'M'}]]))
  const committed = new Ledger(manual.concat(result.changes))
  expect(committed.totals().spending).toBe(1050)
  expect(committed.importReceipts()[0]).toMatchObject({amount:money(-800,'USD'),settled:money(-1050)})
  const extra = {...committed.importReceipts()[0]!,attachment:'raw'}
  expect(() => new Ledger([...manual,extra])).toThrow()
})

test('monthly review measures and reconciles 1,000 unique synthetic rows', () => {
  const lines = Array.from({length:1000},(_,i) => '15/01/2026,Shop '+i+','+(i+1)+',,SGD')
  const source = [file('main','a',...lines,'TOTAL,500500,0')]
  const start = performance.now()
  const result = preview(new Ledger(),month,source)
  const reviewed = performance.now()
  const ledger = new Ledger(result.changes)
  const repeated = preview(ledger,month,source)
  const end = performance.now()
  expect(result.counts.added).toBe(1000)
  expect(repeated.counts.skipped).toBe(1000)
  expect(ledger.totals().spending).toBe(50050000)
  console.log('Review / replay plus repeat ms',Math.round(reviewed-start),Math.round(end-reviewed))
})
