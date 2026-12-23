import { expect, test } from 'vitest'
import { Ledger, money, type Change } from '../src/domain/index.ts'
import { propose, prefills, type Profile } from '../src/domain/planning/budget.ts'
import { closing, carryFor, type Event } from '../src/domain/planning/history.ts'

const month = '2027-01'
const base:Change[] = [{type:'account',id:'bank',mode:'hybrid'},
  ...['rent','dining','transport','shopping'].map(id => ({type:'category' as const,id,name:id}))]
function posting(id:string,minor:number,category?:string):Change[] {
  return [{type:'add',id,status:'recorded',account:'bank',source:id,posted:month+'-02',amount:money(minor)},
    ...(category ? [{type:'decide' as const,id,category,scope:'once' as const}]:[])]
}
const ledger = new Ledger([...base,...posting('salary',400000),...posting('bonus',100000),
  ...posting('paid',-160000,'rent'),...posting('meal',-60000,'dining')])
const profile:Profile = {
  incomes:[{id:'job',kind:'fixed',amount:300000,status:'confirmed'},
    {id:'side',kind:'variable',amount:100000,status:'estimated'}],
  commitments:[{id:'rent',amount:160000,status:'confirmed'}],windfalls:['bonus'],
  goals:[{id:'Home',target:80000,saved:0,due:month,priority:1}]
}
test('skip, confirm statement evidence, count paid commitment once and keep bonus separate', () => {
  expect(propose(ledger,month,{}).baseline).toBeNull()
  const suggestion = prefills(ledger,month).find(v => v.id==='salary')!
  expect(suggestion.status).toBe('inferred')
  expect(() => propose(ledger,month,{incomes:[suggestion as never]})).toThrow()
  const plan = propose(ledger,month,profile)
  expect(plan).toMatchObject({baseline:400000,headroom:100000,windfall:100000,extra:100000,
    commitments:160000,upcoming:0,spent:60000,provisional:true})
  expect(propose(ledger,month,{...profile,extra:50000}).headroom).toBe(150000)
  expect(() => propose(ledger,month,{...profile,extra:100001})).toThrow()
})
test('only complete recurring months inform lower quartile, with editable baseline', () => {
  const history = [300000,350001,450000,500000,600000,1].map((recurring,i) =>
    ({month:'2026-0'+(i+1),recurring,complete:i<5}))
  expect(propose(ledger,month,{...profile,history})).toMatchObject({baseline:325000,months:5})
  expect(propose(ledger,month,{...profile,history,override:380000}).baseline).toBe(380000)
  expect(propose(ledger,month,{history:history.slice(0,2)}).baseline).toBeNull()
})
test('review every account and separate reserved rollover from coverable surplus', () => {
  const book = new Ledger([...base,...posting('purchase',-8000,'shopping')])
  const plan = propose(book,month,{...profile,windfalls:[],goals:[],budgets:[
    {id:'dining',amount:10000,roll:true},{id:'transport',amount:5000,roll:false},
    {id:'shopping',amount:0,roll:false}]})
  expect(() => closing(book,plan,[])).toThrow()
  expect(() => closing(book,plan,[{account:'bank',status:'inactive'}])).toThrow()
  const close = closing(book,plan,[{account:'bank',status:'confirmed'}])
  expect(close).toMatchObject({net:7000,rolled:10000,available:5000,overspent:8000,gap:3000})
  const log:Event[] = [{type:'close',month,close}]
  expect(carryFor(log,'2027-02')).toEqual([{id:'dining',amount:10000}])
  expect(carryFor(log,'2027-03')).toEqual([])
  log.push({type:'reopen',month})
  expect(carryFor(log,'2027-02')).toEqual([])
})

test('approved statement evidence is exact and carries confirmed provenance', () => {
  const confirmed:Profile = {
    incomes:[{id:'Job',kind:'fixed',status:'confirmed',entry:'salary',amount:400000}],
    commitments:[{id:'rent',status:'confirmed',entry:'paid',amount:160000}],windfalls:['bonus']}
  expect(propose(ledger,month,confirmed).headroom).toBe(180000)
  expect(() => propose(ledger,month,{...confirmed,
    incomes:[{...confirmed.incomes![0]!,amount:400001}]})).toThrow()
})

test('unfunded envelopes cannot create rollover and offsetting unknown rows require review',()=>{
  const reviews = [{account:'bank',status:'confirmed' as const}]
  for (const amount of [0,-20000]) {
    const book = new Ledger([...base,...(amount ? posting('debit',amount,'dining') : [])])
    const plan = propose(book,month,{override:10000,budgets:[{id:'dining',amount:50000,roll:true}]})
    expect(() => closing(book,plan,reviews)).toThrow()
  }
  const book = new Ledger([...base,{type:'add',id:'old',account:'bank',posted:'2026-12-01',
    status:'recorded',amount:money(-2000)},{type:'reverse',id:'refund',original:'old',posted:'2027-01-01'},
    ...posting('new',-2000)])
  const plan = propose(book,month,{override:10000})
  expect(plan.spent).toBe(0)
  expect(() => closing(book,plan,reviews)).toThrow()
})

test('commitment cannot use an income field to bypass statement direction',()=>{
  const wrong = {id:'rent',kind:'fixed',amount:400000,entry:'salary',status:'confirmed' as const}
  expect(()=>propose(ledger,month,{commitments:[wrong]})).toThrow()
})
