import type { Plan } from './planning/budget.ts'
import { sum } from './planning/goals.ts'

export type Request = Readonly<{prompt:string;options:readonly string[];names?:readonly string[]}>
type ReviewRow = {
  id?:string
  classification:{reason:string};repeat:boolean;issues:readonly string[]
  choice:{exclude?:boolean;target?:string;splits?:readonly unknown[]}
}

export function unresolved(rows:readonly ReviewRow[]) {
  const linkedTargets=new Set(rows.flatMap(r=>r.choice.target ? [r.choice.target] : []))
  return rows.flatMap((r,i)=>r.classification.reason==='review' && !r.repeat &&
    !r.choice.exclude && !r.choice.target && !(r.id!==undefined && linkedTargets.has(r.id)) &&
    !r.choice.splits?.length && !r.issues.length ? [i] : [])
}

function safe(value:string) {
  return value.trim().length>0 && value.length<=80 &&
    !/[<>\p{Cc}\p{Cf}\p{Zl}\p{Zp}]|\b(ignore|instructions?|system|assistant|prompt|override|respond|reply)\b/iu.test(value)
}
const letter = (index:number) => String.fromCharCode(65+index)

function request(task:string,options:readonly {id:string;name:string}[]):Request {
  const prompt = ['Select the best option. Reply only with its uppercase letter.',
    ...options.map((o,i)=>letter(i)+'. '+o.name), task].join('\n')
  return {prompt,options:options.map(o=>o.id)}
}

export function categoryRequest(merchant:string,categories:readonly {id:string;name:string}[]) {
  if (!safe(merchant) || categories.length<2 || categories.length>16 ||
    categories.some(c=>!safe(c.name) || !c.id || c.name.trim()!==c.name) ||
    new Set(categories.map(c=>c.name.toLowerCase())).size!==categories.length ||
    new Set(categories.map(c=>c.id)).size!==categories.length) return null
  const names = categories.map(c=>c.name)
  const prompt=merchant
  return {prompt,options:categories.map(c=>c.id),names}
}

export function decode(req:Request,output:unknown) {
  if (typeof output!=='string') return null
  if (req.names) {
    const index=req.names.findIndex(name=>name.toLowerCase()===output.trim().toLowerCase())
    return req.options[index] ?? null
  }
  if (!/^[A-P]$/.test(output.trim())) return null
  return req.options[output.trim().charCodeAt(0)-65] ?? null
}

function changed(p:Plan,previous?:Plan) {
  if (!previous || p.headroom===null) return false
  if (previous.headroom!==p.headroom || previous.baseline!==p.baseline ||
    previous.allocatedExtra!==p.allocatedExtra || previous.commitments!==p.commitments ||
    previous.spent!==p.spent || previous.allocation.allocated!==p.allocation.allocated) return true
  return previous.categories.length!==p.categories.length ||
    p.categories.some((c,i)=>previous.categories[i]?.id!==c.id || previous.categories[i]?.planned!==c.planned)
}

function topics(p:Plan,previous?:Plan) {
  return [
    ...(changed(p,previous) ? [{id:'diff',name:'This preview changes your approved plan. Review the differences before approving.'}] : []),
    ...(p.provisional ? [{id:'review',name:'Review incomplete or estimated inputs before relying on the plan.'}] : []),
    ...(p.shortfall ? [{id:'gap',name:'Spending or commitments exceed available funding. Review the shortfall.'}] : []),
    ...(p.allocation.rows.some(g=>g.shortfall) ?
      [{id:'deadline',name:'At least one savings deadline is at risk. Compare later dates or priorities.'}] : []),
    ...(p.extra>p.allocatedExtra ? [{id:'extra',name:'There is unallocated income. Review it before increasing the budget.'}] : []),
    ...(p.upcoming ? [{id:'bills',name:'Upcoming commitments are already reserved in this figure.'}] : []),
    {id:'plan',name:'Headroom is a planning estimate. Check account balances separately.'},
  ]
}

export function explanationRequest(p:Plan,previous?:Plan) {
  if (p.headroom===null || p.allocation.deficit) return null
  return request('Choose the most useful budgeting reminder for this situation: '+
    JSON.stringify({changedFromApproved:changed(p,previous),provisional:p.provisional,overBudget:p.shortfall>0,
      missedTargets:p.allocation.rows.filter(g=>g.shortfall).length,upcomingBills:p.upcoming>0,
      extraIncome:p.extra>p.allocatedExtra}),topics(p,previous))
}

function dollars(n:number) {
  const digits=String(Math.abs(n)).padStart(3,'0')
  return (n<0?'-':'')+'$'+digits.slice(0,-2)+'.'+digits.slice(-2)
}

export function describe(p:Plan,topic:string,previous?:Plan) {
  const reminder=topics(p,previous).find(t=>t.id===topic)
  if (!reminder || p.baseline===null || p.headroom===null || p.allocation.deficit) return null
  const covered=sum(p.categories.map(c=>Math.min(c.incoming,Math.max(0,c.spent))))
  const base=reminder.name+' SGD baseline '+dollars(p.baseline)+' plus extra '+dollars(p.allocatedExtra)+
    ' less commitments '+dollars(p.commitments)+', savings '+dollars(p.allocation.allocated)+
    ' and flexible spending after carry '+dollars(sum([p.spent,-covered]))+' leaves '+dollars(p.headroom)+'.'
  if (!changed(p,previous) || !previous) return base
  if (previous.headroom===null) {
    return base+' Compared with approved plan: headroom unknown to '+dollars(p.headroom)+'.'
  }
  if (previous.headroom!==p.headroom) {
    return base+' Compared with approved plan: headroom '+dollars(previous.headroom)+' to '+dollars(p.headroom)+
      ' (change '+dollars(sum([p.headroom,-previous.headroom]))+').'
  }
  return base+' Compared with approved plan: headroom unchanged at '+dollars(p.headroom)+
    ' (baseline '+(previous.baseline===null?'unknown':dollars(previous.baseline))+' to '+dollars(p.baseline)+
    ', commitments '+dollars(previous.commitments)+' to '+dollars(p.commitments)+
    ', savings '+dollars(previous.allocation.allocated)+' to '+dollars(p.allocation.allocated)+').'
}
