import type { Ledger } from '../ledger.ts'

export type Evidence = {
  id:string; account:string; posted:string; minor:number; merchant:string; reference:string
  manual:boolean; canLink:boolean
}
export type Match = {
  target:string; kind:'manual'|'overlap'|'transfer'|'repayment'|'duplicate'
  confidence:'high'|'medium'|'low'; reason:string
}

const norm = (text:string) => text.normalize('NFC').trim().toLowerCase()
const pair = (a:Evidence,b:Evidence) => JSON.stringify([a.account,norm(a.merchant),b.account,norm(b.merchant)])

export function matcher(ledger:Ledger, pending:Evidence[]) {
  const references = new Map(ledger.importReceipts().filter(r => r.reference).map(r => [r.entry,r.reference]))
  const existing = new Map<string,Evidence>()
  const buckets = new Map<number,Evidence[]>()
  const patterns = new Set<string>()
  for (const entry of ledger.entries()) {
    const value = entry.settled ?? entry.amount
    if (entry.status !== 'recorded' || entry.reversalOf || entry.reversedBy || value.currency !== 'SGD') continue
    existing.set(entry.id,{id:entry.id, account:entry.account, posted:entry.posted, minor:value.minor,
      merchant:entry.signals.merchant ?? '', reference:references.get(entry.id) ?? '',
      manual:!entry.source,canLink:!entry.linked && !entry.splits.length})
  }
  for (const row of ledger.entries()) {
    const a = existing.get(row.id)
    const b = row.linked && existing.get(row.linked)
    if (a && b && a.merchant && b.merchant) patterns.add(pair(a,b))
  }
  for (const item of [...existing.values(),...pending]) {
    const key = Math.abs(item.minor)
    const bucket = buckets.get(key) ?? []
    bucket.push(item)
    buckets.set(key,bucket)
  }
  return (row:Evidence):Match[] => {
    const matches:Match[] = []
    for (const other of buckets.get(Math.abs(row.minor)) ?? []) {
      if (other.id === row.id) continue
      const days = Math.abs(Date.parse(other.posted)-Date.parse(row.posted))/86400000
      if (row.account === other.account && row.minor === other.minor) {
        const reference = !!row.reference && row.reference === other.reference
        const merchant = !!row.merchant && norm(row.merchant) === norm(other.merchant)
        if (!reference && (days > 3 || (!merchant && days > 0))) continue
        matches.push({target:other.id, kind:other.manual ? 'manual':'overlap',
          confidence:reference ? 'high' : merchant && !days ? 'medium':'low',
          reason:'Same account and amount' + (reference ? ', same reference':'') +
            (merchant ? ', same merchant':'') + ', '+days+' days apart'})
      } else if (row.account !== other.account && row.minor === -other.minor
        && row.canLink && other.canLink && days <= 5) {
        const learned = patterns.has(pair(row,other))
        const card = /card|repayment|payment received/i.test(row.merchant+' '+other.merchant)
        matches.push({target:other.id, kind:card ? 'repayment':'transfer',
          confidence:learned ? 'high' : days === 0 ? 'medium':'low',
          reason:'Opposite SGD amounts across accounts, '+days+' days apart' +
            (learned ? ', previously confirmed pair':'')})
      }
      if (matches.length > 100) throw new RangeError('Too many possible matches. Narrow the selection.')
    }
    return matches
  }
}
