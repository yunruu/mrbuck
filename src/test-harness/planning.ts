import type { VaultService } from '../vault/vault-service.ts'
import { openPlanning } from '../adapters/storage/planning-vault.ts'
import type { Plan, Profile } from '../domain/planning/budget.ts'
import type { Review } from '../domain/planning/history.ts'
import type { Goal } from '../domain/planning/goals.ts'
import { minor } from '../domain/ingestion/layouts.ts'

type Session = Awaited<ReturnType<typeof openPlanning>>
type View = ReturnType<Session['view']>
const node = <K extends keyof HTMLElementTagNameMap>(tag:K,text='') => {
  const element = document.createElement(tag)
  element.textContent = text
  return element
}
function button(text:string,click:()=>void) {
  const b = node('button',text)
  b.onclick = click
  return b
}
function input(parent:HTMLElement,name:string,value='',type='text') {
  const label = node('label',name)
  const field = node('input')
  field.type = type
  field.value = value
  field.autocomplete = 'off'
  field.setAttribute('aria-label',name)
  label.append(field)
  parent.append(label)
  return field
}
function check(parent:HTMLElement,name:string,value=false) {
  const field = input(parent,name,'','checkbox')
  field.checked = value
  return field
}
function select(parent:HTMLElement,name:string,options:string[][],value?:string) {
  const label = node('label',name)
  const field = node('select')
  field.setAttribute('aria-label',name)
  for (const [key,text] of options) field.add(new Option(text,key))
  if (value!==undefined) field.value=value
  label.append(field)
  parent.append(label)
  return field
}
function group(parent:HTMLElement,title:string) {
  const box = node('details')
  box.append(node('summary',title))
  parent.append(box)
  return box
}
function decimal(n?:number) {
  if (n===undefined) return ''
  const s = String(Math.abs(n)).padStart(3,'0')
  return (n<0 ? '-' : '')+s.slice(0,-2)+'.'+s.slice(-2)
}
const display = (n:number|null) => n===null ? 'Unknown' : '$'+decimal(n)

function rows<T>(box:HTMLElement,title:string,items:T[],make:(line:HTMLElement,item?:T)=>()=>T) {
  const readers = new Map<HTMLElement,()=>T>()
  function add(item?:T) {
    const line = node('div')
    line.className='row'
    readers.set(line,make(line,item))
    line.append(button('Remove',()=>{ readers.delete(line); line.remove(); box.dispatchEvent(new Event('input',{bubbles:true})) }))
    box.append(line)
  }
  box.append(button(title,()=>{add();box.dispatchEvent(new Event('input',{bubbles:true}))}))
  items.forEach(add)
  return {add,read:()=>Array.from(readers.values(),read=>read())}
}

function editor(root:HTMLElement,info:View,p:Profile,month:string) {
  const categories = info.categories.map(c=>[c.id,c.name])
  const income = group(root,'1 · Income and evidence')
  income.open=true
  const statuses = [['estimated','Estimated'],['confirmed','Confirmed']]
  const incomes = rows(income,'Add income',p.incomes ?? [],(line,item)=>{
    const name = input(line,'Income name',item?.id)
    const amount = input(line,'Monthly income',decimal(item?.amount))
    const kind = select(line,'Income type',[['fixed','Fixed'],['variable','Variable']],item?.kind)
    const status = select(line,'Income status',statuses,item?.status)
    return ():NonNullable<Profile["incomes"]>[number] => ({
      id:name.value,amount:minor(amount.value),kind:kind.value==='fixed'?'fixed':'variable',
      status:status.value==='confirmed'?'confirmed':'estimated',
      ...(item?.entry && amount.value===decimal(item.amount) && status.value==='confirmed' ? {entry:item.entry} : {}),
    })
  })
  const history = rows(income,'Add income month',p.history ?? [],(line,item)=>{
    const date = input(line,'Prior month',item?.month,'month')
    const amount = input(line,'Recurring only, excluding windfalls',decimal(item?.recurring))
    const complete = check(line,'Complete month',item?.complete)
    return () => ({month:date.value,recurring:minor(amount.value),complete:complete.checked})
  })
  const override = input(income,'Optional baseline override',decimal(p.override))
  const extra = input(income,'Extra income to allocate',decimal(p.extra))
  const expenses = group(root,'2 · Commitments and flexible budgets')
  const none = check(expenses,'No commitments',p.commitments?.length===0)
  const commitments = rows(expenses,'Add commitment',p.commitments ?? [],(line,item)=>{
    const id = select(line,'Commitment category',categories,item?.id)
    const amount = input(line,'Monthly commitment',decimal(item?.amount))
    const status = select(line,'Commitment status',statuses,item?.status)
    return ():NonNullable<Profile["commitments"]>[number] => ({id:id.value,amount:minor(amount.value),status:status.value==='confirmed'?'confirmed':'estimated',
      ...(item?.entry && id.value===item.id && amount.value===decimal(item.amount) &&
        status.value==='confirmed' ? {entry:item.entry} : {})})
  })
  const budgets = rows(expenses,'Add category budget',p.budgets ?? [],(line,item)=>{
    const id = select(line,'Flexible category',categories,item?.id)
    const amount = input(line,'Monthly budget',decimal(item?.amount))
    const roll = check(line,'Roll surplus',item?.roll)
    return () => ({id:id.value,amount:minor(amount.value),roll:roll.checked})
  })
  const exceptional = new Map<string,HTMLInputElement>()
  for (const s of info.suggestions) {
    const line = node('div','Inferred · '+s.posted+' · '+s.description+' · '+display(s.amount))
    if (s.income) {
      exceptional.set(s.id,check(line,'Windfall',p.windfalls?.includes(s.id)))
      line.append(button('Confirm as income',()=>{
        incomes.add({id:s.description,kind:'fixed',amount:s.amount,status:'confirmed',entry:s.id})
        root.dispatchEvent(new Event('input'))
      }))
    } else if (s.category) {
      const id = s.category
      line.append(button('Confirm as commitment',()=>{
        commitments.add({id,amount:s.amount,status:'confirmed',entry:s.id})
        expenses.open=true
        root.dispatchEvent(new Event('input'))
      }))
    }
    income.append(line)
  }
  const simulation = group(root,'3 · Compare savings goals')
  simulation.append(node('p','Lower priority numbers go first. Reserve a monthly amount to override the suggested contribution.'))
  const noGoals = check(simulation,'No goals',p.goals?.length===0)
  const goals = rows<Goal>(simulation,'Add goal',p.goals ?? [],(line,item)=>{
    const id = input(line,'Goal name',item?.id)
    const target = input(line,'Target',decimal(item?.target))
    const saved = input(line,'Already saved',decimal(item?.saved ?? 0))
    const due = input(line,'Deadline',item?.due ?? month,'month')
    const priority = input(line,'Priority',String(item?.priority ?? 1),'number')
    const reserve = input(line,'Reserved per month',decimal(item?.reserve))
    const slider = input(line,'Compare reservation','','range')
    slider.min='0'
    slider.step='1'
    function sync() {
      slider.max=String(Math.max(0,Number(target.value)-Number(saved.value)))
      slider.value=reserve.value || '0'
    }
    sync()
    target.oninput=saved.oninput=reserve.oninput=sync
    slider.oninput=()=>{ reserve.value=slider.value }
    return () => ({id:id.value,target:minor(target.value),saved:minor(saved.value),due:due.value,
      priority:priority.valueAsNumber,...(reserve.value ? {reserve:minor(reserve.value)} : {})})
  })
  return ():Profile => {
    const fixed = commitments.read()
    const targets = goals.read()
    return {incomes:incomes.read(),history:history.read(),budgets:budgets.read(),
      ...(fixed.length || none.checked ? {commitments:fixed} : {}),
      ...(targets.length || noGoals.checked ? {goals:targets} : {}),
      windfalls:[...exceptional].filter(([,v])=>v.checked).map(([id])=>id),
      ...(override.value ? {override:minor(override.value)} : {}),...(extra.value ? {extra:minor(extra.value)} : {})}
  }
}

function summary(parent:HTMLElement,plan:Plan,info:View) {
  const previous=info.current?.plan
  parent.replaceChildren(node('h3',(plan.provisional?'Provisional · ':'')+'Plan headroom '+display(plan.headroom)))
  parent.append(node('p','SGD planning amount, not a cash balance. '+plan.basis+' · '+plan.months+
    ' complete recurring months · lower quartile '+display(plan.quartile)+' · suggested '+display(plan.suggested)))
  if (plan.missing.length) parent.append(node('p','Review '+plan.missing.join(', ')+'. Import a statement or enter estimates.'))
  parent.append(node('p','Account activity · '+plan.accounts.map(a=>a.account+(a.activity?' recorded':' unverified')).join(' · ')))
  const table = node('table')
  const header = table.insertRow()
  for (const title of ['Monthly figures','Approved','Preview']) header.append(node('th',title))
  for (const key of ['baseline','income','windfall','extra','allocatedExtra','commitments','upcoming','spent','shortfall','headroom'] as const) {
    const line = table.insertRow()
    line.insertCell().textContent = ({extra:'Extra available',allocatedExtra:'Extra allocated',spent:'Flexible spending',
      income:'Recorded recurring income'} as Record<string,string>)[key] ?? key
    line.insertCell().textContent = previous ? display(previous[key]) : '—'
    line.insertCell().textContent = display(plan[key])
  }
  parent.append(table,node('p','Goal contributions '+display(plan.allocation.allocated)+' · Unassigned '+display(plan.allocation.remaining)))
  if (plan.allocation.deficit) parent.append(node('strong','Infeasible reservations. Reduce by '+display(plan.allocation.deficit)))
  for (const g of plan.allocation.rows) {
    const old = previous?.allocation.rows.find(r=>r.id===g.id)
    const progress = node('progress')
    progress.max=Math.max(1,g.target)
    progress.value=g.saved
    parent.append(node('p',g.id+' · saved '+display(g.saved)+' of '+display(g.target)+' · '+
      (old ? display(old.monthly)+' → ' : '')+display(g.monthly)+'/month · need '+display(g.need)+
      ' · projected '+(g.projected ?? 'unfunded')+' · deadline gap '+display(g.shortfall)+
      (g.shortfall ? ' · increase by '+display(g.extraNeeded)+'/month or extend the deadline' : '')),progress)
  }
  for (const c of plan.categories) parent.append(node('p',(info.categories.find(x=>x.id===c.id)?.name ?? c.id)+
    ' · budget '+display(c.planned)+' · prior carry '+display(c.incoming)+' · spent '+display(c.spent)+
    ' · balance '+display(c.balance)+(c.roll?' · roll surplus':'')))
}

export async function startPlanning(vault:VaultService,root:HTMLElement,month:string) {
  if (root.childElementCount) return
  const status = document.getElementById('planStatus')!
  status.textContent=''
  root.append(node('p','Loading…'))
  const life = new AbortController()
  let session:Session
  try {
    session = await openPlanning(vault,month,()=>{life.abort(); root.replaceChildren()})
  } catch {
    root.replaceChildren()
    status.textContent='Choose a month and unlock the vault.'
    return
  }
  if (life.signal.aborted) return
  window.addEventListener('pagehide',()=>session.cancel(),{signal:life.signal})
  const info = session.view()
  const form = node('div')
  const result = node('div')
  const message = node('p')
  message.setAttribute('role','status')
  const save = button('Approve proposal',async ()=>{
    root.inert=true
    try { await session.approve(true); status.textContent='Saved. Reopen to review the approved version.' }
    catch { status.textContent='Could not save. Reload and review the latest plan and records.' }
    finally { root.inert=false }
  })
  save.disabled=true
  root.replaceChildren(node('h3','Planning · '+month),form,result,message,save,button('Discard and exit',()=>session.cancel()))
  const audit = group(root,'Version history · '+info.history.length)
  for (const [index,e] of info.history.entries()) audit.append(node('p',String(index+1)+' · '+e.type+
    (e.type==='plan'?' · baseline '+display(e.plan.baseline)+' · headroom '+display(e.plan.headroom):
      e.type==='close'?' · carried '+display(e.close.rolled)+' · gap '+display(e.close.gap):'')))
  if (info.closed) {
    if (info.current) summary(result,info.current.plan,info)
    form.append(button('Preview reopening',()=>{
      session.reopen()
      message.textContent='Reopen month and withdraw its rollover. History will be retained.'
      save.disabled=false
    }))
    return
  }
  const read = editor(form,info,info.current?.profile ?? {},month)
  function refresh() {
    session.discard()
    save.disabled=true
    try {
      const proposal = session.propose(read())
      summary(result,proposal.plan,info)
      message.textContent=proposal.changed ? 'Review changes · '+(info.current ? proposal.differences.join(', ') || 'profile' : 'New profile') :
        'Matches the approved version.'
      save.disabled=!proposal.approvable
    } catch (error) {
      result.replaceChildren()
      message.textContent=error instanceof RangeError ? error.message : 'Check dates, names and amounts.'
    }
  }
  if (info.reassess) form.prepend(node('strong','Records changed. Reassess before closing.'))
  form.oninput=()=>{vault.touch();refresh()}
  form.append(button('Preview budget',refresh),button('Reset scenario',()=>{
    session.cancel()
    void startPlanning(vault,root,month)
  }))
  if (info.current && !info.reassess) {
    const box = group(root,'Review approved month for closing')
    const reviewers = info.current.plan.accounts.map(a=>[a.account,select(box,a.account,
      [['','Review records'],['confirmed','Records confirmed'],['inactive','No activity']])] as const)
    box.oninput=()=>{session.discard();save.disabled=true}
    box.append(button('Preview close',()=>{
      save.disabled=true
      try {
        const c=session.close(reviewers.map(([account,field])=>({account,status:field.value as Review['status']})))
        summary(result,info.current!.plan,info)
        message.textContent='Close approved plan only. Net '+display(c.net)+' · roll '+display(c.rolled)+
          ' · available '+display(c.available)+' · overspent '+display(c.overspent)+' · offset '+
          display(c.appliedToOverspending)+' · gap '+display(c.gap)+' · remaining surplus '+display(c.surplus)
        save.disabled=false
      } catch { message.textContent='Confirm each account and resolve outstanding records or later closes first.' }
    }))
  }
  refresh()
}
