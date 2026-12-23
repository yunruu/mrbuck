import { fields, label, localDate, requireValid } from '../values.ts'

/** Every amount in this module is an integer number of SGD cents. */
export type Goal = { id:string; target:number; saved:number; due:string; priority:number; reserve?:number }

export function natural(n:number) {
  requireValid(Number.isSafeInteger(n) && n >= 0,'Expected a nonnegative safe integer')
  return n
}

export function sum(values:readonly number[]) {
  const total = Number(values.reduce((s,n) => s+BigInt(n),0n))
  requireValid(Number.isSafeInteger(total),'Amount outside supported range')
  return total
}

export function period(month:string) {
  requireValid(typeof month === 'string','Invalid month')
  localDate(month+'-01')
  return Number(month.slice(0,4))*12+Number(month.slice(5))-1
}

export function calendar(index:number) {
  if (index < 12 || index >= 120000) return null
  return String(Math.floor(index/12)).padStart(4,'0')+'-'+String(index%12+1).padStart(2,'0')
}

function ceiling(amount:number,months:number) {
  return Number((BigInt(amount)+BigInt(months)-1n)/BigInt(months))
}

export function allocate(month:string, available:number, goals:readonly Goal[]) {
  const start = period(month)
  natural(available)
  const seen = new Set<string>()
  const ordered = goals.map(g => {
    fields(g,['id','target','saved','priority','due','reserve'])
    const id = label(g.id)
    requireValid(!seen.has(id),'Duplicate goal')
    seen.add(id)
    const balance = Math.max(0,natural(g.target)-natural(g.saved))
    const months = Math.max(0,period(g.due)-start+1)
    natural(g.priority)
    requireValid(natural(g.reserve ?? 0) <= balance,'Reservation exceeds remaining target')
    return { ...g, balance, months, need:ceiling(balance,Math.max(1,months)) }
  }).sort((a,b) => a.priority-b.priority || a.months-b.months)
  const reserved = sum(ordered.map(g => g.reserve ?? 0))
  const deficit = Math.max(0,reserved-available)
  let remaining = deficit ? available : available-reserved
  const rows = ordered.map(g => {
    const monthly = deficit ? 0 : g.reserve ?? Math.min(g.need,remaining)
    if (g.reserve === undefined) remaining -= monthly
    const gap = BigInt(g.balance)-BigInt(monthly)*BigInt(g.months)
    const shortfall = gap > 0n ? Number(gap) : 0
    const projected = !g.balance ? month : monthly ? calendar(start+ceiling(g.balance,monthly)-1) : null
    return { ...g, monthly, projected, shortfall, extraNeeded:Math.max(0,g.need-monthly) }
  })
  return {rows, deficit, remaining, allocated:available-remaining}
}
