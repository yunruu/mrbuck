import { assistance } from './advice.ts'
import { categoryRequest, unresolved } from '../domain/advice.ts'
import { detect, extract, minor, type Mapping } from '../domain/ingestion/layouts.ts'
import { money } from '../domain/values.ts'
import type { Choice, Statement, preview } from '../domain/ingestion/review.ts'
import { readStatement, messages } from '../adapters/statements/read.ts'
import { openReview } from '../adapters/statements/session.ts'
import { LedgerVault } from '../adapters/storage/ledger-vault.ts'
import type { VaultService } from '../vault/vault-service.ts'

type Review = ReturnType<typeof preview>
const el = <T extends keyof HTMLElementTagNameMap>(tag:T, text='') => {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}
function button(text:string, action:() => void) {
  const node = el('button',text)
  node.onclick = action
  return node
}
function field(parent:HTMLElement, title:string, type='text', value='') {
  const label = el('label',title+' ')
  const input = el('input')
  input.type = type
  input.autocomplete = 'off'
  input.value = value
  label.append(input)
  parent.append(label)
  return input
}
function select(parent:HTMLElement,title:string,options:string[][],value='') {
  const label = el('label',title+' ')
  const input = el('select')
  input.setAttribute('aria-label',title)
  for (const [key,text] of options) input.add(new Option(text,key))
  input.value = value
  label.append(input)
  parent.append(label)
  return input
}
function amount(value?:number) {
  if (value === undefined) return '—'
  const digits = String(Math.abs(value)).padStart(3,'0')
  return (value < 0 ? '-' : '')+digits.slice(0,-2)+'.'+digits.slice(-2)
}

function mapper(container:HTMLElement, rows:string[][], apply:(map:Mapping) => void) {
  container.replaceChildren(el('h3','Unfamiliar layout · map fields'))
  const sample = el('pre',rows.map((r,i) => (i+1)+' · '+r.join(' | ')).join('\n'))
  const header = field(container,'Header row (0 for none)','number','0')
  const fields = el('div')
  const error = el('p')
  function render() {
    fields.replaceChildren()
    const columns = rows[Math.max(0,Number(header.value)-1)] ?? []
    const options = [['','Unmapped'],...columns.map((s,i) => [String(i),(i+1)+' · '+s])]
    const inputs = ['date','merchant','amount','debit','credit','currency','settled','reference','payer','mcc']
      .map(key => [key,select(fields,key,options)] as const)
    const order = select(fields,'Date order',[['','Flag ambiguity'],['DMY','Day first'],['MDY','Month first']])
    const direction = select(fields,'Amount convention',[['','Require sign'],['signed','Positive credit'],['card','Positive charge, CR credit']])
    const sgd = field(fields,'Confirm SGD if currency column absent','checkbox')
    fields.append(button('Confirm mapping',() => {
      const selected = Object.fromEntries(inputs.filter(([,input]) => input.value)
        .map(([key,input]) => [key,Number(input.value)]))
      const mapping:Mapping = { ...selected,header:Number(header.value)-1,
        date:selected.date ?? -1,merchant:selected.merchant ?? -1 }
      if (order.value === 'DMY' || order.value === 'MDY') mapping.order = order.value
      if (direction.value === 'signed' || direction.value === 'card') mapping.direction = direction.value
      if (sgd.checked) mapping.unit = 'SGD'
      try { apply(mapping) } catch { error.textContent = 'Check header, distinct columns and control totals.' }
    }))
  }
  header.onchange = render
  container.append(fields,error,sample)
  render()
}

function editor(card:HTMLElement,row:Review['rows'][number],result:Review,
  ledger:ReturnType<Awaited<ReturnType<typeof openReview>>['current']>) {
  const choice = row.choice
  const actions = [['','Review'],['keep','Keep as distinct'],['exclude','Exclude']]
  for (const match of row.matches) {
    const peer = result.rows.find(r => r.id === match.target) ?? ledger.entry(match.target)
    const merchant = 'merchant' in peer ? peer.merchant : peer.signals.merchant
    actions.push(['match:'+match.target,[match.kind,peer.account,merchant,peer.posted,
      match.confidence,match.reason].join(' · ')])
  }
  const action = select(card,'Disposition',actions,choice.exclude ? 'exclude' :
    choice.keep ? 'keep' : choice.target ? 'match:'+choice.target : '')
  const details = el('details')
  details.append(el('summary','Correct or classify'))
  const date = field(details,'Posted date','date',choice.posted)
  const merchant = field(details,'Merchant','text',choice.merchant)
  const signed = field(details,'Signed amount','text',choice.amount ? amount(choice.amount.minor) : '')
  const unit = field(details,'Currency','text',choice.amount?.currency ?? row.amount?.currency ?? 'SGD')
  const originalUnit = unit.value
  const settlement = field(details,'Signed SGD settlement','text',choice.settled ? amount(choice.settled.minor) : '')
  const alias = field(details,'Merchant alias','text',choice.alias)
  const category = select(details,'Category',[['','Use suggestion'],...ledger.categories().map(c => [c.id,c.name+' ('+c.id+')'])],choice.category)
  const remember = field(details,'Remember category on future rows','checkbox')
  remember.checked = !!choice.remember
  const split = field(details,'Splits (category=amount, one per comma)','text',
    choice.splits?.map(s => s.category+'='+amount(s.minor)).join(','))
  const confirm = field(details,'I verified this irregular line','checkbox')
  confirm.checked = !!choice.confirmLayout
  card.append(details)
  return ():Choice => {
    const edit:Choice = {keep:action.value==='keep', exclude:action.value==='exclude',confirmLayout:confirm.checked}
    if (action.value.startsWith('match:')) edit.target = action.value.slice(6)
    if (date.value) edit.posted = date.value
    if (merchant.value) edit.merchant = merchant.value
    if (signed.value || unit.value !== originalUnit) {
      const entered = signed.value || amount(row.amount?.minor)
      edit.amount = money(minor(entered),unit.value.toUpperCase())
    }
    if (settlement.value) edit.settled = money(minor(settlement.value))
    if (alias.value) edit.alias = alias.value
    if (category.value) { edit.category = category.value; edit.remember = remember.checked }
    if (split.value) edit.splits = split.value.split(',').map(part => {
      const [id,value] = part.split('=')
      return { category:id!.trim(), minor:minor(value?.trim() ?? '') }
    })
    return edit
  }
}

export async function startStatements(vault:VaultService,root:HTMLElement) {
  if (root.childElementCount) return
  const status = el('p','Unlock the vault to review statements.')
  status.setAttribute('role','status')
  root.append(status)
  const finish = (message:string) => {
    root.replaceChildren()
    document.getElementById('statementStatus')!.textContent = message
  }
  const opened = await openReview(vault,() => finish('Draft closed.')).catch(() => null)
  if (!opened || opened.signal.aborted) return finish('Unlock the vault and try again.')
  const session = opened
  const ai=assistance(session.signal)
  window.addEventListener('pagehide',() => session.cancel(),{signal:session.signal})
  const files:Statement[] = []
  const choices = new Map<string,Choice>()
  const ledger = session.current()
  const controls = el('fieldset')
  const account = field(controls,'Existing or new account')
  const accounts = el('datalist')
  accounts.id = 'accounts'
  for (const id of ledger.accountModes().keys()) accounts.append(new Option(id,id))
  account.setAttribute('list',accounts.id)
  const month = field(controls,'Month','month')
  const file = field(controls,'Statement','file')
  file.accept = '.csv,.xlsx,.pdf'
  const password = field(controls,'PDF password','password')
  const mapping = el('div')
  const view = el('div')
  const undo = el('div')
  const approve = button('Approve entire month',() => save(() => session.approve(true)))
  const cancel = button('Cancel import',() => session.cancel())
  function invalidate() {
    ai.reset()
    session.invalidate()
    approve.disabled = true
  }
  async function save(write:() => Promise<unknown>) {
    ai.reset()
    root.inert = true
    try { await write(); finish('Approved changes saved.') }
    catch { finish('Write failed or interrupted. Reload and check saved entries before retrying.') }
    finally { root.inert = false }
  }
  function offerUndo(title:string,change:Parameters<typeof session.undo>[0]) {
    undo.append(button(title,() => save(() => session.undo(change,true))))
  }
  if (!ledger.categories().length) {
    undo.append(button('Approve sample categories · Food and Travel', () => save(() =>
      new LedgerVault(vault).commit(ledger.revision,[
        {type:'category',id:'food',name:'Food'}, {type:'category',id:'travel',name:'Travel'},
      ],true))))
  }
  for (const entry of ledger.entries()) {
    if (entry.linked && entry.id < entry.linked) {
      const peer = ledger.entry(entry.linked)
      offerUndo('Undo transfer · '+entry.account+' ↔ '+peer.account+' '+entry.posted+' '+amount(entry.amount.minor),
        {type:'unlink',left:entry.id,right:peer.id})
    }
  }
  for (const r of ledger.importReceipts()) {
    const entry = ledger.entry(r.entry)
    if (entry.source !== r.source) offerUndo('Undo match · '+r.account+' '+entry.posted+' '+entry.signals.merchant+
      ' · '+r.source.slice(0,8)+' row '+r.source.split(':')[1], {type:'detach',account:r.account,source:r.source})
  }
  const legs = ledger.entries().filter(r => !r.linked && !r.reversalOf && !r.reversedBy &&
    !r.splits.length && r.status === 'recorded' && (r.settled ?? r.amount).currency === 'SGD')
  if (legs.length > 1) {
    const pair = el('details')
    pair.append(el('summary','Correct an existing transfer or repayment'))
    const options = [['','Choose entry'],...legs.map(r => [r.id,[r.account,r.posted,r.signals.merchant,
      amount((r.settled ?? r.amount).minor),r.id.slice(-8)].join(' · ')])]
    const left = select(pair,'First entry',options)
    const right = select(pair,'Opposite entry',options)
    pair.append(button('Approve transfer link',() => {
      const a = legs.find(r => r.id === left.value)
      const b = legs.find(r => r.id === right.value)
      if (!a || !b || a.account === b.account || (a.settled ?? a.amount).minor !== -(b.settled ?? b.amount).minor) {
        status.textContent = 'Choose opposite amounts in different accounts.'
        return
      }
      void save(() => new LedgerVault(vault).commit(ledger.revision,[{type:'link',left:a.id,right:b.id}],true))
    }))
    undo.append(pair)
  }
  let collect = () => {}
  function render() {
    invalidate()
    const result = session.review(month.value,files,choices)
    const {added,matched,skipped} = result.counts
    view.replaceChildren(el('h3',added+' added · '+matched+' matches · '+skipped+' skipped'))
    for (const report of result.reports) {
      const {totals,controls} = report
      view.append(el('p',report.account+' · '+report.version+' · '+report.from+' to '+report.to+
        ' · SGD debit '+amount(totals.debit)+' / control '+amount(controls.debit)+
        ' · credit '+amount(totals.credit)+' / control '+amount(controls.credit)+
        (report.incomplete ? ' · incomplete totals':'')+(report.balanced ? '':' · control mismatch')))
    }
    const uncertain = field(view,'Only uncertain rows','checkbox')
    const edits = new Map<string,() => Choice>()
    const cards = result.rows.map(row => {
      const card = el('article')
      const reason = row.classification.reason
      const value = row.amount
      const source = el('div',row.account+' · Line '+(row.index+1)+' · '+row.text)
      const summary = el('div',[row.posted,row.merchant,value?.currency,amount(value?.minor),
        row.settled && 'SGD '+amount(row.settled.minor),row.classification.category,reason,
        row.repeat ? 'Duplicate · same file and row' : row.choice.exclude ? 'Excluded' : row.issues.join(', ')].filter(Boolean).join(' · '))
      card.append(source,summary)
      if (!row.repeat) edits.set(row.id,editor(card,row,result,ledger))
      card.oninput = invalidate
      view.append(card)
      return {card,flag:!!row.issues.length || !!row.matches.length || reason==='review'}
    })
    const labels=ledger.categories()
    const pending=unresolved(result.rows).flatMap(index=>{
      const row=result.rows[index]!
      const request=categoryRequest(row.merchant,labels)
      return request ? [{index,request}] : []
    })
    ai.offer(view,'Suggest categories locally',pending.map(p=>p.request),(answers,output)=>{
      answers.forEach((id,i)=>{
        const label=labels.find(c=>c.id===id)
        if (!label) return
        const index=pending[i]!.index
        const row=result.rows[index]!
        const line=el('div',row.account+' · line '+(row.index+1)+' · '+row.merchant+' → '+label.name+' ')
        line.append(button('Use in preview',()=>{
          const selection=cards[index]!.card.querySelector<HTMLSelectElement>('select[aria-label="Category"]')!
          selection.value=label.id
          try { collect(); render() } catch { invalidate(); status.textContent='Check corrections.' }
        }))
        output.append(line)
      })
    })
    uncertain.onchange = () => cards.forEach(({card,flag}) => { card.hidden = uncertain.checked && !flag })
    collect = () => { for (const [id,read] of edits) choices.set(id,read()) }
    status.textContent = result.ready ? 'Review the proposed changes before approving.' :
      result.problem || 'Resolve flagged issues and control differences.'
    approve.disabled = !result.changes.length
  }
  const update = button('Update preview',() => {
    invalidate()
    try { collect(); render() } catch { status.textContent = 'Check corrections, dates and signed amounts.' }
  })
  const load = button('Read locally',async () => {
    const input = file.files?.[0]
    const id = account.value.trim()
    if (!id || !month.value || !input) { status.textContent = 'Choose account, month and file.'; return }
    invalidate()
    controls.disabled = true
    view.inert = true
    update.disabled = true
    undo.hidden = true
    status.textContent = 'Reading locally…'
    const secret = password.value
    password.value = ''
    file.value = ''
    function resume() {
      controls.disabled = false
      view.inert = false
      update.disabled = false
      undo.hidden = !!files.length
      month.disabled = !!files.length
      mapping.replaceChildren()
    }
    try {
      collect()
      const data = await readStatement(input,secret,session.signal)
      if (session.signal.aborted) return
      function add(map?:Mapping) {
        extract(data.rows,map)
        files.push({account:id,...data,...(map && {mapping:map})})
        try { render() } catch (error) { files.pop(); throw error }
        resume()
      }
      if (detect(data.rows)) add()
      else {
        status.textContent = 'Confirm fields before review.'
        mapper(mapping,data.rows,add)
      }
    } catch (error) {
      resume()
      const message = (error as Error).message
      status.textContent = Object.values(messages).includes(message) ? message : 'Check duplicate selection, corrections and statement totals.'
    }
  })
  invalidate()
  status.textContent = 'Review one month across accounts. Add each file separately.'
  controls.append(accounts,load)
  update.disabled = true
  root.append(controls,mapping,undo,view,update,approve,cancel)
}
