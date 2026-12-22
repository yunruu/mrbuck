import { localDate, money, requireValid, type Money } from '../values.ts'

export type Mapping = {
  header:number; date:number; merchant:number; currency?:number; amount?:number
  debit?:number; credit?:number; reference?:number; settled?:number; payer?:number; mcc?:number
  order?:'DMY'|'MDY'; direction?:'signed'|'card'; unit?:'SGD'
}
type Grid = readonly (readonly string[])[]
type Layout = { version:string; mapping:Mapping }
type Adapter = (rows:Grid) => Layout | undefined
export type Candidate = {
  index:number; source:string; merchant:string; reference:string; payer:string; mcc:string
  posted?:string; amount?:Money; settled?:Money; issues:string[]
}

function normalize(values:readonly string[]) {
  return values.map(v => v.trim().toLowerCase()).join('|')
}

function family(brands:string[], deposits:string, cards:string): Adapter {
  return rows => {
    const brand = rows[0]?.join(' ').trim().toUpperCase()
    if (!brand || !brands.includes(brand)) return
    const header = normalize(rows[1] ?? [])
    const common = { header:1, date:0, merchant:1, order:'DMY' } as const
    if (header === deposits) return { version:brand+'-deposit-v1',
      mapping:{ ...common, debit:2, credit:3, currency:4 } }
    if (header === cards) return { version:brand+'-card-v1',
      mapping:{ ...common, amount:2, direction:'card', currency:3 } }
    return undefined
  }
}

export const dbsPosb = family(['DBS','POSB'],
  'transaction date|reference|debit amount|credit amount|currency','posting date|description|amount|currency')
export const ocbc = family(['OCBC'],
  'date|description|withdrawal|deposit|currency','posting date|transaction description|amount|currency')
export const uob = family(['UOB'],
  'date|transaction details|withdrawals|deposits|currency','post date|transaction details|amount|currency')

export function detect(rows:Grid) {
  return dbsPosb(rows) ?? ocbc(rows) ?? uob(rows)
}

export function minor(text:string):number {
  requireValid(/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(text), 'Invalid amount')
  const [whole, fraction=''] = text.replaceAll(',','').split('.')
  return money(Number(whole + fraction.padEnd(2,'0'))).minor
}

function posted(text:string, order:Mapping['order']) {
  const parts = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text)
  if (!parts) return localDate(text)
  const [,a,b,y] = parts
  const format = order ?? (Number(a)>12 ? 'DMY' : Number(b)>12 ? 'MDY' : null)
  requireValid(format && a && b, 'Ambiguous date')
  return localDate([y,...(format==='DMY' ? [b,a] : [a,b]).map(v => v.padStart(2,'0'))].join('-'))
}

function parseRow(line:readonly string[], index:number, map:Mapping):Candidate {
  const cell = (n?:number) => n === undefined ? '' : line[n]?.trim() ?? ''
  const issues:string[] = []
  const row:Candidate = { index, source:line.join(' | '), issues, merchant:cell(map.merchant),
    reference:cell(map.reference), payer:cell(map.payer), mcc:cell(map.mcc) }
  if (!row.merchant || row.merchant.length > 512) issues.push('merchant')
  if (row.mcc && !/^\d{4}$/.test(row.mcc)) issues.push('MCC')
  try { row.posted = posted(cell(map.date),map.order) } catch { issues.push('date') }
  const currency = (map.currency === undefined ? map.unit : cell(map.currency).toUpperCase()) ?? ''
  if (!['SGD','USD','EUR','GBP','MYR','AUD','HKD','CNY'].includes(currency)) issues.push('currency')
  try {
    let value:number
    if (map.amount !== undefined) {
      const text = cell(map.amount)
      const suffix = /\s*(CR|DR)$/i.exec(text)?.[1]?.toUpperCase()
      const raw = text.replace(/\s*(CR|DR)$/i,'')
      if (suffix || map.direction === 'card') {
        if (/^[+-]/.test(raw)) issues.push('sign')
        value = minor(raw) * (suffix === 'CR' ? 1 : -1)
      } else {
        if (!map.direction && !/^[+-]/.test(raw)) issues.push('sign')
        value = minor(raw)
      }
    } else {
      const debit = cell(map.debit)
      const credit = cell(map.credit)
      if (!!debit === !!credit || /^[+-]/.test(debit || credit)) issues.push('sign')
      value = minor(debit || credit) * (debit ? -1 : 1)
    }
    requireValid(value,'Zero amount')
    if (!issues.includes('currency')) row.amount = money(value,currency)
    if (currency && currency !== 'SGD') {
      const sgd = minor(cell(map.settled))
      if (Math.sign(sgd) !== Math.sign(value)) issues.push('settlement')
      else row.settled = money(sgd)
    } else if (cell(map.settled)) issues.push('settlement')
  } catch { issues.push(row.amount ? 'settlement' : 'amount') }
  return row
}

export function extract(grid:Grid, mapping?:Mapping) {
  const layout = mapping ? { version:'mapped-v1', mapping } : detect(grid)
  requireValid(layout,'Choose the header and map date, merchant, currency and amount columns')
  const map = layout.mapping
  const header = grid[map.header]
  const width = (map.header === -1 ? grid[0] : header)?.length ?? 0
  if (mapping && header) {
    const date = header[map.date]?.trim()
    requireValid(date && !/\d/.test(date) && header.every(cell => !/^[+-]?\d[\d,.]*$/.test(cell.trim())),
      'Select a text header or use no header')
  }
  const columns = [map.date,map.merchant,map.amount,map.debit,map.credit,map.currency,
    map.reference,map.settled,map.mcc,map.payer].filter(n => n !== undefined)
  requireValid(Number.isInteger(map.header) && width && Number.isInteger(map.date) && Number.isInteger(map.merchant)
    && (map.amount === undefined ? map.debit !== undefined && map.credit !== undefined
      : map.debit === undefined && map.credit === undefined)
    && columns.every(n => Number.isInteger(n) && n >= 0 && n < width)
    && new Set(columns).size === columns.length,'Invalid field mapping')
  const controls: { debit?:number; credit?:number } = {}
  const rows:Candidate[] = []
  grid.forEach((line,index) => {
    const cells = line.map(s => s.trim()).filter(Boolean)
    const first = cells[0]?.toUpperCase() ?? ''
    if (/^(?:GRAND\s+)?TOTALS?\b|^(?:DEBITS?|CREDITS?)\s+TOTALS?\b/.test(first)) {
      const control = /^(?:GRAND\s+)?TOTALS?(?:\s+(DEBITS?|CREDITS?|WITHDRAWALS?|DEPOSITS?))?\s*:?\s*([\d.,]+)?$/.exec(first)
      requireValid(control,'Unrecognized statement control')
      const values = [...(control[2] ? [control[2]] : []),...cells.slice(1)].map(minor)
      const keys = !control[1] ? ['debit','credit'] as const :
        /^(DEBIT|WITHDRAWAL)/.test(control[1]) ? ['debit'] as const : ['credit'] as const
      requireValid(values.length === keys.length && values.every(n => n >= 0),'Invalid statement controls')
      keys.forEach((key,i) => {
        requireValid(controls[key] === undefined,'Repeated control')
        controls[key] = values[i]!
      })
      return
    }
    if (index === map.header || (!mapping && index === 0)) return
    const row = parseRow(line,index,map)
    if (index < map.header || line.length !== width) row.issues.push('layout')
    rows.push(row)
  })
  requireValid(rows.length,'No transaction rows')
  return { version:layout.version, controls, rows }
}
