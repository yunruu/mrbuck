import { Ledger, type Change } from './ledger.ts'
import { fields, requireValid as check } from './values.ts'
import { propose } from './planning/budget.ts'
import { calendar, period } from './planning/goals.ts'
import { active, carryFor, closed, closing, type Event } from './planning/history.ts'

type Clock = Record<string,number>
type Command = {changes:Change[]} | {event:Event} | {reject:string[]}
export type Operation = {source:string; sequence:number; base:Clock; command:Command}
export const deviceKey = (s:unknown):s is string => typeof s==='string' && /^[a-f0-9]{64}$/.test(s)
export const operationId = (op:Operation) => op.source+'.'+op.sequence
const contains = (base:Clock,op:Operation) => (base[op.source]??0)>=op.sequence
const same = (x:unknown,y:unknown) => JSON.stringify(x)===JSON.stringify(y)

export function vector(log:Operation[]):Clock {
  const result:Clock={}
  for(const op of log) result[op.source]=Math.max(result[op.source]??0,op.sequence)
  return result
}

export function append(log:Operation[],source:string,command:Command):Operation[] {
  const base=vector(log)
  return [...log,{source,sequence:(base[source]??0)+1,base,command}]
}

function validate(op:Operation) {
  fields(op,['source','sequence','base','command'])
  check(deviceKey(op.source) && Number.isSafeInteger(op.sequence) && op.sequence>0,'Invalid operation')
  const keys=Object.keys(op.base)
  fields(op.base,keys)
  check(keys.length<=64 && keys.every(k=>deviceKey(k) && Number.isSafeInteger(op.base[k]) &&
    op.base[k]!>0 && op.base[k]!<=10000) && (op.base[op.source]??0)===op.sequence-1,'Invalid base')
  const c=op.command
  if('changes' in c){
    fields(c,['changes'])
    check(Array.isArray(c.changes) && c.changes.length>0,'Empty batch')
  } else if('event' in c){
    fields(c,['event'])
    period(c.event.month)
  } else {
    fields(c,['reject'])
    check(Array.isArray(c.reject) && c.reject.length>0 && c.reject.every(id=>typeof id==='string'),'Missing decision')
  }
}

// Causal predecessors have strictly smaller vector sums. Break ties by immutable ID.
export function union(local:Operation[],incoming:Operation[]) {
  check(Array.isArray(incoming) && incoming.length<=20000,'Oversized queue')
  const byId=new Map<string,Operation>()
  for(const op of [...local,...incoming]){
    validate(op)
    const id=operationId(op)
    const existing=byId.get(id)
    check(!existing || same(existing,op),'Conflicting operation ID')
    byId.set(id,op)
  }
  check(byId.size<=10000,'Replication history limit')
  const depth=(op:Operation)=>Object.values(op.base).reduce((a,b)=>a+b,0)
  return [...byId.values()].sort((a,b)=>depth(a)-depth(b) || (operationId(a)<operationId(b)?-1:1))
}

function facts(change:Change):string[] {
  const source=(account:string,id:string)=>JSON.stringify(['source',account,id])
  switch(change.type){
    case 'category': case 'removeCategory': return ['category:'+change.id]
    case 'rule': case 'removeRule': return ['rule:'+change.id]
    case 'alias': case 'removeAlias': return ['alias:'+change.merchant.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase()]
    case 'link': case 'unlink': return ['entry:'+change.left,'entry:'+change.right]
    case 'reverse': return ['entry:'+change.id,'entry:'+change.original]
    case 'account': return ['account:'+change.id]
    case 'detach': case 'receipt': return [source(change.account,change.source)]
    case 'add': return ['entry:'+change.id,...(change.source?[source(change.account,change.source)]:[])]
    case 'edit': case 'decide': return ['entry:'+change.id]
    default: throw new RangeError('Unknown change')
  }
}

function validateEvent(e:Event,changes:Change[],events:Event[]) {
  const {month}=e
  const ledger=new Ledger(changes)
  if(e.type==='plan'){
    fields(e,['type','month','profile','plan'])
    const expected=propose(ledger,month,e.profile,carryFor(events,month))
    check(!closed(events,month) && !expected.allocation.deficit && same(e.plan,expected),'Invalid plan')
    return
  }
  const next=calendar(period(month)+1)
  check(!next || !closed(events,next),'Dependent close')
  if(e.type==='close'){
    fields(e,['type','month','close'])
    const plan=active(events,month)?.plan
    check(plan && !closed(events,month) && same(e.close,closing(ledger,plan,e.close.reviews)),'Invalid close')
  } else {
    fields(e,['type','month'])
    check(e.type==='reopen' && closed(events,month),'Invalid reopen')
  }
}

type Conflict={fact:string;choices:string[]}
type Ruling={rejected:string[];kept:string[];superseded:string[]}
function keys(op:Operation){
  const c=op.command
  return 'changes' in c ? c.changes.flatMap(facts) : 'event' in c ? ['month:'+c.event.month] : []
}

function project(log:Operation[],rulings:Map<string,Ruling>) {
  const rejected=new Set<string>()
  const live:Operation[]=[]
  const conflicts:Conflict[]=[]
  const decisions=new Map<string,{id:string;keep:boolean}[]>()
  // A later decision can settle opposing concurrent decisions. Equal votes coalesce.
  for(let i=log.length-1;i>=0;i--){
    const op=log[i]!
    const id=operationId(op)
    if(rejected.has(id)) continue
    const ruling=rulings.get(id)
    if(ruling){
      for(const target of [...ruling.kept,...ruling.rejected]){
        const votes=decisions.get(target)??[]
        votes.push({id,keep:ruling.kept.includes(target)})
        decisions.set(target,votes)
      }
      for(const target of [...ruling.rejected,...ruling.superseded]) rejected.add(target)
    }
    live.push(op)
  }
  for(const [fact,votes] of decisions){
    if(votes.some(v=>v.keep!==votes[0]!.keep)){
      conflicts.push({fact:'decision:'+fact,choices:votes.map(v=>v.id)})
    }
  }
  live.reverse()
  const changes:Change[]=[],events:Event[]=[]
  for(const {command} of live){
    if('changes' in command) for(const change of command.changes) changes.push(change)
    if('event' in command) events.push(command.event)
  }
  // A discarded frontier does not make a superseded edit a new concurrent proposal.
  const writers=new Map<string,Operation[]>()
  for(const op of log){
    for(const fact of new Set(keys(op))){
      const rivals=(writers.get(fact)??[]).filter(prev=>!contains(op.base,prev))
      if(!rejected.has(operationId(op))) rivals.push(op)
      writers.set(fact,rivals)
    }
  }
  for(const [fact,ops] of writers) if(ops.length>1) conflicts.push({fact,choices:ops.map(operationId)})
  return {live,changes,events,conflicts}
}

export function inspect(input:Operation[]) {
  const log=union([],input)
  const seen=new Map<string,Operation>()
  const rulings=new Map<string,Ruling>()
  for(const op of log){
    for(const [source,n] of Object.entries(op.base)){
      const parent=seen.get(source+'.'+n)
      check(parent && Object.entries(parent.base).every(([k,v])=>(op.base[k]??0)>=v),'Incomplete causal base')
    }
    if('reject' in op.command){
      const prior=project(log.filter(prev=>contains(op.base,prev)),rulings)
      const rejected=op.command.reject
      const choices=new Set(prior.conflicts.flatMap(c=>c.choices))
      check(rejected.every(id=>choices.has(id)) &&
        prior.conflicts.every(c=>c.choices.filter(k=>!rejected.includes(k)).length===1),'Invalid conflict decision')
      const kept=[...choices].filter(k=>!rejected.includes(k))
      const superseded=new Set<string>()
      for(const c of prior.conflicts){
        const winner=seen.get(c.choices.find(k=>kept.includes(k))!)!
        for(const losing of c.choices.filter(k=>rejected.includes(k))){
          const loser=seen.get(losing)!
          for(const edit of prior.live) if(contains(loser.base,edit) && !contains(winner.base,edit) &&
            keys(edit).includes(c.fact)){
            check(new Set(keys(edit)).size===1,'Resolve dependent batch separately')
            superseded.add(operationId(edit))
          }
        }
      }
      rulings.set(operationId(op),{rejected,kept,superseded:[...superseded]})
    }
    seen.set(operationId(op),op)
  }
  const {live,changes,events,conflicts}=project(log,rulings)
  if(!conflicts.length){
    new Ledger(changes)
    // Recompute approved plans against their actual historical inputs, never a peer's totals.
    for(const op of live) if('event' in op.command){
      const prior=project(log.filter(prev=>contains(op.base,prev)),rulings)
      validateEvent(op.command.event,prior.changes,prior.events)
    }
  }
  return {conflicts,changes,events}
}
