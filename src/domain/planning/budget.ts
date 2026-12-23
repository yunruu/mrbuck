import type { Ledger, Entry } from '../ledger.ts'
import { fields, label, requireValid } from '../values.ts'
import { allocate, natural, period, sum, type Goal } from './goals.ts'

type Amount = { id:string; amount:number }
type Fact = Amount & { status:'estimated'|'confirmed'; entry?:string }
export type Profile = {
  incomes?:(Fact & {kind:'fixed'|'variable'})[]
  commitments?:Fact[]
  history?:{month:string; recurring:number; complete:boolean}[]
  goals?:Goal[]
  budgets?:(Amount & {roll:boolean})[]
  override?:number
  windfalls?:string[]
  extra?:number
}
const actual = (row:Entry,month:string) => row.status === 'recorded' && !row.linked && row.posted.startsWith(month+'-')

export function prefills(ledger:Ledger,month:string) {
  period(month)
  const matched = new Set(ledger.importReceipts().map(receipt=>receipt.entry))
  return ledger.entries().flatMap(row => {
    const value = row.settled ?? row.amount
    if (!actual(row,month) || (!row.source && !matched.has(row.id)) || row.reversalOf || row.reversedBy || value.currency !== 'SGD') return []
    return [{id:row.id,amount:Math.abs(value.minor),status:'inferred' as const,
      description:row.signals.payer ?? row.signals.merchant ?? row.account,
      posted:row.posted,category:ledger.classification(row.id).category,income:value.minor>0}]
  })
}

function unique(ids:string[]) {
  requireValid(new Set(ids.map(label)).size === ids.length,'Duplicate identifier')
}

function observations(ledger:Ledger,month:string,windfalls:string[]) {
  const expenses = new Map<string,number>()
  const active = new Set<string>()
  let income = 0
  let windfall = 0
  let pending = 0
  let unresolved = 0
  let uncategorised = 0
  const exceptional = new Set(windfalls)
  for (const row of ledger.entries()) {
    if (row.posted.startsWith(month+'-') && row.status === 'recorded') active.add(row.account)
    if (!actual(row,month)) continue
    const peer = row.reversalOf ?? row.reversedBy
    if (peer && ledger.entry(peer).posted.startsWith(month+'-')) continue
    const amount = row.settled ?? row.amount
    if (amount.currency !== 'SGD') { pending++; continue }
    const original = row.reversalOf ? ledger.entry(row.reversalOf) : row
    if (original.amount.minor > 0) {
      if (exceptional.delete(row.id)) {
        requireValid(!row.reversedBy && !row.reversalOf,'Invalid exceptional credit')
        windfall = sum([windfall,amount.minor])
      } else income = sum([income,amount.minor])
      continue
    }
    const parts = row.splits.length ? row.splits :
      [{category:ledger.classification(row.id).category,minor:amount.minor}]
    for (const part of parts) {
      if (!part.category) {
        unresolved++
        uncategorised = sum([uncategorised,-part.minor])
      }
      else expenses.set(part.category,sum([expenses.get(part.category) ?? 0,-part.minor]))
    }
  }
  requireValid(!exceptional.size,'Review exceptional income for this month')
  return {income,windfall,pending,unresolved,uncategorised,expenses,active}
}

function lowerQuartile(month:string,history:NonNullable<Profile['history']>) {
  unique(history.map(h => h.month))
  const values:number[] = []
  for (const h of history) {
    fields(h,['month','recurring','complete'])
    requireValid(period(h.month)<period(month) && typeof h.complete==='boolean','Check income history')
    natural(h.recurring)
    if (h.complete) values.push(h.recurring)
  }
  const months = values.length
  const lower = values.sort((a,b) => a-b).slice(0,Math.floor(months/2))
  const mid = Math.floor(lower.length/2)
  const quartile = months<3 ? null : lower.length%2 ? lower[mid]! :
    Number((BigInt(lower[mid-1]!)+BigInt(lower[mid]!))/2n)
  return {months,quartile}
}

export function propose(ledger:Ledger,month:string,profile:Profile,carry:Amount[] = []) {
  period(month)
  fields(profile,['incomes','commitments','history','goals','budgets','override','windfalls','extra'])
  const {incomes=[],commitments=[],history=[],goals=[],budgets=[],windfalls=[],override,extra=0} = profile
  for (const list of [incomes,commitments,history,goals,budgets,windfalls]) requireValid(Array.isArray(list),'Invalid list')
  unique(incomes.map(i => i.id))
  unique([...commitments,...budgets].map(v => v.id))
  unique(windfalls)
  const facts = [...incomes,...commitments]
  const sources = prefills(ledger,month)
  unique(facts.flatMap(f => f.entry === undefined ? [] : [f.entry]))
  for (const [i,fact] of facts.entries()) {
    const credit = i<incomes.length
    fields(fact,credit ? ['id','amount','status','entry','kind'] : ['id','amount','status','entry'])
    natural(fact.amount)
    requireValid(fact.status==='estimated' || fact.status==='confirmed','Confirm inferred values first')
    if (fact.entry !== undefined) {
      const source = sources.find(s => s.id===fact.entry)
      requireValid(fact.status==='confirmed' && source && source.income===credit &&
        source.amount===fact.amount && !windfalls.includes(source.id) &&
        (credit || source.category===fact.id),'Reconfirm statement evidence')
    }
  }
  for (const i of incomes) requireValid(i.kind==='fixed' || i.kind==='variable','Invalid income type')
  for (const c of commitments) ledger.category(c.id)
  for (const b of budgets) {
    fields(b,['id','amount','roll'])
    ledger.category(b.id)
    natural(b.amount)
    requireValid(typeof b.roll==='boolean','Choose a rollover policy')
  }
  const {months,quartile} = lowerQuartile(month,history)
  const estimate = incomes.length ? sum(incomes.map(i => i.amount)) : null
  const suggested = estimate===null ? quartile : Math.min(estimate,quartile ?? estimate)
  const baseline = override===undefined ? suggested : natural(override)
  const observed = observations(ledger,month,windfalls)
  const extraAvailable = sum([observed.windfall,Math.max(0,observed.income-(baseline ?? observed.income))])
  requireValid(natural(extra)<=extraAvailable,'Extra allocation exceeds observed extra income')
  const spentBy = (id:string) => observed.expenses.get(id) ?? 0
  const committed = sum(commitments.map(c => Math.max(c.amount,spentBy(c.id))))
  const upcoming = sum(commitments.map(c => Math.max(0,c.amount-spentBy(c.id))))
  const fixed = new Set(commitments.map(c => c.id))
  requireValid(carry.every(c => !fixed.has(c.id)),'Review carried categories before changing commitments')
  const ids = new Set([...budgets,...carry].map(b => b.id))
  for (const id of observed.expenses.keys()) if (!fixed.has(id)) ids.add(id)
  const categories = Array.from(ids,id => {
    const budget = budgets.find(b => b.id===id)
    const incoming = carry.find(c => c.id===id)?.amount ?? 0
    const planned = budget?.amount ?? 0
    const spent = spentBy(id)
    return {id,planned,incoming,spent,balance:sum([planned,incoming,-spent]),roll:budget?.roll ?? false}
  })
  const spent = sum([observed.uncategorised,...categories.map(c => c.spent)])
  const covered = sum(categories.map(c => Math.min(c.incoming,Math.max(0,c.spent))))
  const flexible = sum([observed.uncategorised,...categories.map(c => Math.max(c.planned,c.spent-c.incoming))])
  const capacity = sum([baseline ?? 0,extra,-committed,-flexible])
  const allocation = allocate(month,Math.max(0,capacity),goals)
  const fundingGap = Math.max(0,sum([committed,...categories.map(c=>c.planned),allocation.allocated,
    -(baseline ?? 0),-extra]))
  const headroom = baseline===null ? null : sum([baseline,extra,-committed,-allocation.allocated,-spent,covered])
  const accounts = Array.from(ledger.accountModes().keys(),account => ({account,activity:observed.active.has(account)}))
  const missing = [...(baseline===null ? ['income estimate or complete recurring history'] : []),
    ...(profile.commitments===undefined ? ['commitments'] : []),...(profile.goals===undefined ? ['goals'] : []),
    ...(observed.pending ? ['SGD settlements'] : []),...(observed.unresolved ? ['category review'] : [])]
  return {month,ledgerRevision:ledger.revision,currency:'SGD',scale:2,months,quartile,estimate,suggested,baseline,
    basis:override!==undefined ? 'manual' : baseline===null ? 'missing' :
      quartile!==null && baseline===quartile ? 'lower quartile' : 'entered recurring income',
    commitments:committed,upcoming,spent,headroom,allocation,categories,accounts,missing,
    provisional:!!missing.length || facts.some(f => f.status==='estimated') || accounts.some(a => !a.activity),
    income:observed.income,windfall:observed.windfall,extra:extraAvailable,allocatedExtra:extra,
    fundingGap,shortfall:Math.max(0,-capacity),pending:observed.pending,unresolved:observed.unresolved,uncategorised:observed.uncategorised}
}
export type Plan = ReturnType<typeof propose>
