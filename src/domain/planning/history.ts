import type { Ledger } from '../ledger.ts'
import { fields, requireValid } from '../values.ts'
import { calendar, period, sum } from './goals.ts'
import type { Plan, Profile } from './budget.ts'

export type Review = {account:string;status:'confirmed'|'inactive'}
export function closing(ledger:Ledger,plan:Plan,reviews:Review[]) {
  requireValid(plan.ledgerRevision===ledger.revision && !plan.pending && !plan.unresolved && !plan.fundingGap &&
    plan.baseline!==null && !plan.allocation.deficit,'Resolve missing or stale records before closing')
  const accounts = ledger.accountModes()
  requireValid(reviews.length===accounts.size && accounts.size && new Set(reviews.map(r=>r.account)).size===reviews.length,
    'Review every account for this period')
  for (const r of reviews) {
    fields(r,['account','status'])
    const row = plan.accounts.find(a=>a.account===r.account)
    requireValid(row && accounts.has(r.account) && (r.status==='confirmed' || r.status==='inactive' && !row.activity),
      'Confirm records or verify no activity')
  }
  const carry = plan.categories.filter(c => c.balance>0 && c.roll).map(c=>({id:c.id,amount:c.balance}))
  const rolled = sum(carry.map(c=>c.amount))
  const available = sum(plan.categories.filter(c=>!c.roll && c.balance>0).map(c=>c.balance))
  const overspent = sum(plan.categories.map(c=>Math.max(0,-c.balance)))
  return {reviews,carry,rolled,available,overspent,net:sum([rolled,available,-overspent]),
    gap:Math.max(0,overspent-available),surplus:Math.max(0,available-overspent),
    appliedToOverspending:Math.min(available,overspent),ledgerRevision:ledger.revision}
}

export type Version = {type:'plan';month:string;profile:Profile;plan:Plan}
export type Event = Version | {type:'close';month:string;close:ReturnType<typeof closing>} |
  {type:'reopen';month:string}

export function active(log:Event[],month:string) {
  return log.findLast((e):e is Version => e.month===month && e.type==='plan')
}

export function closed(log:Event[],month:string) {
  const last = log.findLast(e => e.month===month && e.type!=='plan')
  return last?.type==='close' ? last.close : null
}

export function carryFor(log:Event[],month:string) {
  const previous = calendar(period(month)-1)
  return previous ? closed(log,previous)?.carry ?? [] : []
}
