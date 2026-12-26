import type { VaultService } from '../../vault/vault-service.ts'
import type { Ledger } from '../../domain/ledger.ts'
import { prefills, propose, type Profile, type Plan } from '../../domain/planning/budget.ts'
import { calendar, period } from '../../domain/planning/goals.ts'
import { active, carryFor, closed, closing, type Event, type Review } from '../../domain/planning/history.ts'
import { LedgerVault, withWriter, changed, onJournal } from './ledger-vault.ts'

const key = 'mrbuck-planning'
const same = (a:unknown,b:unknown) => JSON.stringify(a)===JSON.stringify(b)

async function history(vault:VaultService):Promise<Event[]> {
  const record = await vault.getRecord('preference',key)
  if (!record) return []
  const {version,events} = record.payload
  if (version!==1 || !Array.isArray(events) ||
    !events.every(e=>e && ['plan','close','reopen'].includes(e.type) && typeof e.month==='string')) {
    throw new RangeError('Unsupported planning history')
  }
  return events
}

export async function openPlanning(vault:VaultService,month:string,onRelease:()=>void = () => {}) {
  period(month)
  const book = new LedgerVault(vault)
  let snapshot:{ledger:Ledger;events:Event[]}|undefined
  let pending:Event|undefined
  let released = false
  let saving = false
  function release() {
    if (released) return
    released = true
    snapshot = undefined
    pending = undefined
    unsubscribe()
    unwatch()
    onRelease()
  }
  const unsubscribe = vault.onLock(release)
  const unwatch=onJournal(vault,replaced=>{ if(replaced) release() })
  try {
    const [ledger,events] = await Promise.all([book.read(),history(vault)])
    if (released) throw new Error('Session ended')
    snapshot = {ledger,events}
  } catch (error) {
    release()
    throw error
  }

  function read() {
    if (!snapshot || saving) throw new Error('Reload planning session')
    return snapshot
  }
  function preview(profile:Profile) {
    pending = undefined
    const {ledger,events} = read()
    if (closed(events,month)) throw new Error('Reopen month before changing its plan')
    const current = active(events,month)
    const plan = propose(ledger,month,profile,carryFor(events,month))
    const differences = (Object.keys(plan) as (keyof Plan)[]).filter(k=>!same(current?.plan[k],plan[k]))
    const changed = !!differences.length || !same(profile,current?.profile)
    if (changed && !plan.allocation.deficit) pending = structuredClone({type:'plan',month,profile,plan})
    return {plan,changed,differences,approvable:!!pending}
  }

  function view() {
    const {ledger,events} = read()
    const current = active(events,month)
    const previous = events.filter(e=>e.type==='plan' && e.month<month)
      .sort((a,b)=>a.month<b.month ? -1 : a.month>b.month ? 1 : 0).at(-1)
    const carry = carryFor(events,month)
    const incoming = new Map(current?.plan.categories.filter(c=>c.incoming).map(c=>[c.id,c.incoming]))
    let reassess = !!current && (current.plan.ledgerRevision!==ledger.revision ||
      incoming.size!==carry.length || carry.some(c=>incoming.get(c.id)!==c.amount))
    if(current && !reassess){
      try { reassess=!same(current.plan,propose(ledger,month,current.profile,carry)) }
      catch { reassess=true }
    }
    const suggestions = prefills(ledger,month)
    const imported = new Set(suggestions.map(s=>s.id))
    const manualCredits = ledger.entries().filter(row=>!imported.has(row.id) &&
      row.status==='recorded' && !row.reversalOf && !row.reversedBy && !row.linked &&
      row.posted.startsWith(month+'-') && (row.settled ?? row.amount).currency==='SGD' &&
      row.amount.minor>0).map(r=>({id:r.id,posted:r.posted,account:r.account,amount:(r.settled ?? r.amount).minor}))
    return structuredClone({current,previous:previous?.type==='plan' ? previous.profile : undefined,
      history:events.filter(e=>e.month===month),closed:closed(events,month),reassess,
      categories:ledger.categories(),suggestions,manualCredits})
  }

  function checkNext(events:Event[]) {
    const next = calendar(period(month)+1)
    if (next && closed(events,next)) throw new Error('Reopen the following month first')
  }
  return {
    view, propose:preview,
    discard() { read(); pending=undefined },
    cancel() { if (!saving) release() },
    close(reviews:Review[]) {
      pending = undefined
      const {ledger,events} = read()
      const {current,closed:done,reassess} = view()
      if (!current || done || reassess) throw new Error('Review the current open plan first')
      checkNext(events)
      const close = closing(ledger,current.plan,reviews)
      pending = structuredClone({type:'close',month,close})
      return close
    },
    reopen() {
      pending = undefined
      const {events} = read()
      if (!closed(events,month)) throw new Error('Month is already open')
      checkNext(events)
      pending = {type:'reopen',month}
    },
    async approve(approved:boolean) {
      const {ledger,events} = read()
      if (approved!==true || !pending) {
        pending = undefined
        throw new Error('Review and approve first')
      }
      const command = pending
      saving = true
      try {
        await withWriter(vault,async () => {
          const [latest,log] = await Promise.all([book.read(),history(vault)])
          if (released || latest.revision!==ledger.revision || !same(log,events)) {
            throw new Error('Stale proposal. Reload and review.')
          }
          await vault.putRecord('preference',key,{version:1,events:[...log,command]})
        })
        changed(vault)
      } finally { release() }
    },
  }
}
