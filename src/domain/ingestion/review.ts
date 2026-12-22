import { Ledger, type Receipt, type Change } from '../ledger.ts'
import { checkedAmount, localDate, money, requireValid, type Money } from '../values.ts'
import { extract, type Candidate, type Mapping } from './layouts.ts'
import { matcher, type Evidence, type Match } from './matches.ts'

export type Statement = {
  account:string; digest:string; rows:string[][]; mapping?:Mapping
}
export type Choice = {
  exclude?:boolean; keep?:boolean; target?:string; posted?:string; merchant?:string
  amount?:Money; settled?:Money; confirmLayout?:boolean; alias?:string
  category?:string; remember?:boolean; splits?:{ category:string; minor:number }[]
}

function corrected(input:Candidate, choice:Choice, month:string) {
  const row = { ...input }
  const issues = new Set(input.issues)
  if (choice.confirmLayout) issues.delete('layout')
  if (choice.posted) {
    row.posted = localDate(choice.posted)
    issues.delete('date')
  }
  if (choice.merchant?.trim()) {
    row.merchant = choice.merchant.trim()
    issues.delete('merchant')
  }
  if (choice.amount) {
    row.amount = checkedAmount(choice.amount)
    for (const issue of ['amount','currency','sign','settlement']) issues.delete(issue)
    delete row.settled
  }
  if (choice.settled) {
    row.settled = checkedAmount(choice.settled)
    issues.delete('settlement')
  }
  if (row.amount && (row.amount.currency === 'SGD' ? row.settled :
    row.settled?.currency !== 'SGD' || Math.sign(row.settled.minor) !== Math.sign(row.amount.minor))) {
    issues.add('settlement')
  }
  if (row.posted && !row.posted.startsWith(month+'-')) issues.add('outside month')
  return { ...row, issues:[...issues] }
}

function prepare(ledger:Ledger, file:Statement, month:string, choices:ReadonlyMap<string,Choice>,
  accepted:ReadonlyMap<string,Receipt>) {
  requireValid(file.account.trim() && file.account.length <= 256 && /^[a-f0-9]{64}$/.test(file.digest),'Invalid statement')
  const { rows:input, controls, version } = extract(file.rows,file.mapping)
  let debit = 0n
  let credit = 0n
  let incomplete = false
  const rows = input.map(item => {
    const source = file.digest+':'+item.index
    const id = JSON.stringify([file.account,source])
    const choice = choices.get(id) ?? {}
    // Control totals cover the full file, including rows approved in another month.
    const prior = accepted.get(id)
    const row = corrected(item,prior ?? choice,month)
    const amount = row.settled ?? row.amount
    if (amount?.currency !== 'SGD' || row.issues.some(v => ['amount','sign','currency','settlement'].includes(v))) {
      incomplete = true
    } else if (amount.minor < 0) debit -= BigInt(amount.minor)
    else credit += BigInt(amount.minor)
    const signals = { ...(row.merchant && { merchant:row.merchant }), ...(row.payer && { payer:row.payer }),
      ...(/^\d{4}$/.test(row.mcc) && { mcc:row.mcc }) }
    const classification = choice.category ?
      { category:choice.category, reason:choice.remember ? 'remember':'once' } :
      ledger.suggest(choice.alias ? { ...signals, merchant:choice.alias } : signals)
    const evidence:Evidence = { id,account:file.account,posted:row.posted ?? '',minor:amount?.minor ?? 0,
      merchant:row.merchant, reference:row.reference,manual:false,canLink:!choice.splits?.length }
    return { ...row, text:row.source, source,id,choice,signals,classification,evidence,version,
      account:file.account, matches:[] as Match[], repeat:false }
  })
  const dates = rows.flatMap(r => r.posted ?? []).sort()
  const totals = { debit:money(Number(debit)).minor, credit:money(Number(credit)).minor }
  const balanced = (controls.debit === undefined || !incomplete && controls.debit === totals.debit)
    && (controls.credit === undefined || !incomplete && controls.credit === totals.credit)
  return { account:file.account,version,rows,controls,totals,balanced,incomplete,from:dates.at(0),to:dates.at(-1) }
}

export function preview(ledger:Ledger, month:string, files:readonly Statement[],
  choices:ReadonlyMap<string,Choice> = new Map()) {
  localDate(month+'-01')
  requireValid(files.length > 0 && files.reduce((n,f) => n+f.rows.length,0) <= 5000,'Invalid selection size')
  const accepted = new Map(ledger.importReceipts().map(r => [JSON.stringify([r.account,r.source]),r]))
  const reports = files.map(file => prepare(ledger,file,month,choices,accepted))
  const rows = reports.flatMap(r => r.rows)
  const ids = new Set(rows.map(r => r.id))
  requireValid(ids.size === rows.length,'Duplicate file for account')
  const receipts = new Map(ledger.importReceipts().map(r => [JSON.stringify([r.account,r.source]),r.entry]))
  for (const entry of ledger.entries()) {
    if (entry.source) receipts.set(JSON.stringify([entry.account,entry.source]),entry.id)
  }
  const active = rows.filter(row => {
    const target = receipts.get(row.id)
    if (target) {
      row.repeat = true
      row.matches.push({target,kind:'duplicate',confidence:'high',reason:'Same account, file digest and source row'})
    }
    return !target && !row.choice.exclude && !row.issues.length
  })
  const find = matcher(ledger,active.map(row => row.evidence))
  const links:Change[] = []
  const paired = new Set<string>()
  const matches = new Map<string,string>()
  const targets = new Set<string>()
  for (const row of active) {
    row.matches = find(row.evidence)
    const { target,keep } = row.choice
    if (!target) continue
    const match = row.matches.find(m => m.target === target)
    if (!match || keep || paired.has(row.id)) {
      row.issues.push('invalid match')
      continue
    }
    if (match.kind === 'transfer' || match.kind === 'repayment') {
      const peer = active.find(r => r.id === target)
      if (paired.has(target) || peer?.choice.keep || peer?.choice.target || matches.has(target)) {
        row.issues.push('conflicting pair')
        continue
      }
      paired.add(row.id)
      paired.add(target)
      links.push({ type:'link',left:row.id,right:target })
    } else {
      const key = JSON.stringify([row.source.split(':')[0],target])
      if (targets.has(key) || matches.has(target) || [...matches.values()].includes(row.id)
        || (ids.has(target) && !active.find(r => r.id === target)?.choice.keep)) {
        row.issues.push('choose one retained purchase per match')
        continue
      }
      targets.add(key)
      matches.set(row.id,target)
    }
  }
  const changes:Change[] = []
  const provenance:Change[] = []
  const modes = new Map(ledger.accountModes())
  const counts = { added:0,matched:links.length,skipped:rows.length-active.length }
  for (const row of active) {
    const { id,account,choice,posted,amount,settled,source,signals,reference } = row
    if (!posted || !amount) throw new RangeError('Incomplete posting')
    if (row.matches.length && !choice.keep && !paired.has(id) && !matches.has(id)) row.issues.push('resolve match')
    const entry = matches.get(id) ?? id
    provenance.push({ type:'receipt',entry,account,source,layout:row.version,reference,posted,amount,...(settled && {settled}) })
    if (entry !== id) {
      if (choice.category || choice.splits || choice.alias) row.issues.push('review classification on retained entry')
      counts.matched++
      continue
    }
    if (!modes.has(account)) {
      changes.push({type:'account',id:account,mode:'statement'})
      modes.set(account,'statement')
    }
    if (choice.alias) changes.push({ type:'alias',merchant:row.merchant,canonical:choice.alias })
    changes.push({ type:'add',id,source,posted,account,amount,status:'recorded',signals,
      ...(settled && {settled}), ...(choice.splits && { splits:choice.splits }) })
    if (choice.category) changes.push({ type:'decide',id,category:choice.category,
      scope:choice.remember ? 'remember':'once' })
    counts.added++
  }
  let ready = reports.every(r => r.balanced) &&
    rows.every(r => r.repeat || r.choice.exclude || !r.issues.length)
  const batch = changes.concat(provenance,links)
  let problem = ''
  if (ready) {
    try {
      const projected = new Ledger(batch,ledger)
      for (const row of rows) {
        if (row.choice.exclude) continue
        const entry = receipts.get(row.id) ?? matches.get(row.id) ?? row.id
        row.classification = projected.classification(entry)
      }
    } catch (error) {
      ready = false
      problem = error instanceof RangeError ? error.message : 'Invalid batch'
    }
  }
  return { revision:ledger.revision, rows, reports, counts, ready, problem,
    changes:ready ? batch : [] }
}
