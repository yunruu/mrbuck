import { Catalog, signals, type CategoryChange, type Classification, type Signals } from './categories.ts'
import { checkedAmount, comparable, fields, label, localDate, money, negate, requireValid, type Money } from './values.ts'

type Mode = 'manual' | 'statement' | 'hybrid'
type Split = Readonly<{ category: string; minor: number }>
type Posting = { posted: string; amount: Money; settled?: Money; splits?: readonly Split[] }
type Add = Posting & {
  type: 'add'; id: string; account: string; status: 'recorded' | 'predicted'
  signals?: Signals; source?: string
}
type Decision = { type: 'decide'; id: string; category: string; scope: 'once' | 'remember' }

export type Receipt = Readonly<{
  type:'receipt'; account:string; source:string; entry:string; layout:string; reference:string
  posted:string; amount:Money; settled?:Money
}>

export type Change = Receipt | { type:'detach'; account:string; source:string }
  | { type:'unlink'; left:string; right:string }
  | CategoryChange | Add | Decision
  | { type: 'account'; id: string; mode: Mode }
  | ({ type: 'edit'; id: string } & Posting)
  | { type: 'reverse'; id: string; original: string; posted: string }
  | { type: 'link'; left: string; right: string }

// Changes are persisted verbatim. Reject extra fields even when they would be
// ignored by the projection, so raw attachments cannot enter the vault journal.
const allowedFields: Record<Change['type'], readonly string[]> = {
  account: ['type', 'id', 'mode'],
  add: ['type', 'id', 'account', 'status', 'signals', 'source', 'posted', 'amount', 'settled', 'splits'],
  edit: ['type', 'id', 'posted', 'amount', 'settled', 'splits'],
  reverse: ['type', 'id', 'original', 'posted'],
  receipt: ['type','account','source','entry','layout','reference','posted','amount','settled'],
  detach: ['type','account','source'],
  unlink: ['type','left','right'],
  link: ['type', 'left', 'right'],
  decide: ['type', 'id', 'category', 'scope'],
  category: ['type', 'id', 'name', 'parent', 'colour'],
  removeCategory: ['type', 'id'],
  alias: ['type', 'merchant', 'canonical'],
  removeAlias: ['type', 'merchant'],
  rule: ['type', 'id', 'match', 'category'],
  removeRule: ['type', 'id'],
}

export type Entry = Readonly<{
  id: string; account: string; status: Add['status']; posted: string
  amount: Money; settled: Money | null; splits: readonly Split[]
  signals: Signals; source: string | null
  linked: string | null; reversalOf: string | null; reversedBy: string | null
}>

function reporting(row: Entry): Money {
  return row.settled ?? row.amount
}

function actual(row: Entry): boolean {
  return row.status === 'recorded' && row.linked === null
}

function posting(input: Posting, catalog: Catalog) {
  const amount = checkedAmount(input.amount)
  const settled = input.settled === undefined ? null : checkedAmount(input.settled)
  if (settled) {
    requireValid(amount.currency !== 'SGD' && settled.currency === 'SGD'
      && Math.sign(amount.minor) === Math.sign(settled.minor), 'Invalid settlement')
  }
  const total = (settled ?? amount).minor
  const parts = input.splits === undefined ? [] : input.splits
  requireValid(Array.isArray(parts) && parts.length !== 1, 'Invalid split count')
  let sum = 0n
  const splits = Array.from(parts, (part: Split) => {
    fields(part, ['category', 'minor'])
    const { category, minor } = part
    requireValid(Number.isSafeInteger(minor) && Math.sign(minor) === Math.sign(total), 'Invalid split')
    sum += BigInt(minor)
    return Object.freeze({ category: catalog.reference(category), minor })
  })
  requireValid(!splits.length || sum === BigInt(total), 'Unbalanced split')
  return { posted: localDate(input.posted), amount, settled, splits: Object.freeze(splits) }
}

// A projection of approved changes. A failed replay never exposes a partial projection.
export class Ledger {
  private readonly accounts = new Map<string, Mode>()
  private readonly rows = new Map<string, Entry>()
  private readonly receipts = new Map<string, Receipt>()
  private readonly sources = new Map<string, string>()
  private readonly catalog = new Catalog()
  private readonly decisions = new Map<string, Decision>()
  private readonly remembered = new Map<string, string>()
  private readonly learned = new Map<string, Set<string>>()
  readonly revision: number

  constructor(changes: readonly Change[] = [], base?: Ledger) {
    // Fork immutable entries into independent indexes for speculative review.
    if (base) {
      this.accounts = new Map(base.accounts)
      this.rows = new Map(base.rows)
      this.sources = new Map(base.sources)
      this.receipts = new Map(base.receipts)
      this.remembered = new Map(base.remembered)
      this.decisions = new Map(base.decisions)
      for (const [id,c] of base.catalog.categories) this.catalog.categories.set(id,c)
      for (const [id,r] of base.catalog.rules) this.catalog.rules.set(id,r)
      for (const [key,alias] of base.catalog.aliases) this.catalog.aliases.set(key,alias)
      for (const id of base.catalog.referenced) this.catalog.referenced.add(id)
    }
    requireValid(Array.isArray(changes), 'Invalid changes')
    for (const change of changes) this.apply(change)
    this.revision = (base?.revision ?? 0) + changes.length
    // Rebuild against current aliases. Conflicting confirmations survive as ambiguity.
    for (const [id, category] of this.remembered) {
      const key = this.catalog.key(this.entry(id).signals)
      const categories = this.learned.get(key) ?? new Set<string>()
      categories.add(category)
      this.learned.set(key, categories)
    }
    // A sparse match must not hide contradictory evidence from more specific confirmations.
    for (const [id, category] of this.remembered) {
      for (const key of this.catalog.partialKeys(this.entry(id).signals)) {
        this.learned.get(key)?.add(category)
      }
    }
  }

  entry(id: string): Entry {
    const row = this.rows.get(id)
    requireValid(row, 'Unknown entry')
    return row
  }

  importReceipts(): readonly Receipt[] { return Array.from(this.receipts.values()) }
  entries(): readonly Entry[] { return Array.from(this.rows.values()) }
  accountModes(): ReadonlyMap<string, Mode> { return new Map(this.accounts) }
  category(id: string) { return this.catalog.category(id) }
  categories() { return Array.from(this.catalog.categories.values()) }
  aliases() { return new Map(this.catalog.aliases) }
  rules() { return Array.from(this.catalog.rules.values()) }

  suggest(value: Signals): Classification {
    return this.catalog.suggest(value, this.learned)
  }

  classification(id: string): Classification {
    const row = this.entry(id)
    const decision = this.decisions.get(row.reversalOf ?? id)
    return decision ? { reason: decision.scope, category: decision.category } : this.suggest(row.signals)
  }

  reviewQueue(): string[] {
    return this.entries().filter(row => actual(row) && !row.reversalOf && !row.reversedBy
      && !row.splits.length && this.classification(row.id).reason === 'review').map(row => row.id)
  }

  missingSettlements(): string[] {
    return this.entries().filter(row => actual(row) && reporting(row).currency !== 'SGD').map(row => row.id)
  }

  totals(currency = 'SGD', scale = 2) {
    const unit = money(0, currency, scale)
    let income = 0n
    let spending = 0n
    for (const row of this.rows.values()) {
      if (!actual(row)) continue
      const amount = reporting(row)
      comparable(amount, unit)
      // A refund offsets the original direction instead of creating new income.
      const direction = row.reversalOf ? -amount.minor : amount.minor
      if (direction > 0) income += BigInt(amount.minor)
      else spending -= BigInt(amount.minor)
    }
    const asMinor = (n: bigint) => money(Number(n), currency, scale).minor
    return { currency, scale, income: asMinor(income), spending: asMinor(spending), net: asMinor(income - spending) }
  }

  private editable(id: string): Entry {
    const row = this.entry(id)
    requireValid(!row.linked && !row.reversalOf && !row.reversedBy, 'Linked or reversed entry')
    return row
  }

  private add(change: Add): void {
    const { account, status, id } = change
    label(id)
    requireValid(this.accounts.has(account) && (status === 'recorded' || status === 'predicted'), 'Invalid entry')
    const data = posting(change, this.catalog)
    const evidence = signals(change.signals === undefined ? {} : change.signals)
    const source = change.source === undefined ? null : label(change.source)
    if (source) {
      requireValid(status === 'recorded', 'Prediction cannot claim a source')
      const key = JSON.stringify([account, source])
      const fingerprint = JSON.stringify([data.posted, data.amount, data.settled, evidence])
      const previous = this.sources.get(key)
      if (previous !== undefined) {
        const existing = this.rows.get(id)
        requireValid(previous === fingerprint && (!existing ||
          (existing.source === source && existing.account === account)), 'Conflicting source evidence')
        return
      }
      requireValid(!this.receipts.has(key), 'Conflicting matched source')
      this.sources.set(key, fingerprint)
    }
    requireValid(!this.rows.has(id), 'Duplicate entry')
    this.rows.set(id, Object.freeze({ id, account, status, ...data, signals: evidence, source,
      linked: null, reversalOf: null, reversedBy: null }))
  }

  private reverse(change: Extract<Change, { type: 'reverse' }>): void {
    const original = this.editable(change.original)
    const id = label(change.id)
    requireValid(actual(original) && !this.rows.has(id), 'Invalid reversal')
    const splits = original.splits.map(({ category, minor }) => Object.freeze({ category, minor: -minor }))
    this.rows.set(id, Object.freeze({ ...original, id, source: null, posted: localDate(change.posted),
      amount: negate(original.amount), settled: original.settled && negate(original.settled),
      splits: Object.freeze(splits), reversalOf: original.id }))
    this.rows.set(original.id, Object.freeze({ ...original, reversedBy: id }))
  }

  private link(left: Entry, right: Entry): void {
    const a = reporting(left)
    const b = reporting(right)
    comparable(a, b)
    requireValid(actual(left) && actual(right) && left.account !== right.account && a.minor === -b.minor
      && !left.splits.length && !right.splits.length, 'Invalid transfer')
    this.rows.set(left.id, Object.freeze({ ...left, linked: right.id }))
    this.rows.set(right.id, Object.freeze({ ...right, linked: left.id }))
  }

  private apply(change: Change): void {
    requireValid(change && typeof change.type === 'string' && Object.hasOwn(allowedFields, change.type), 'Unknown change')
    fields(change, allowedFields[change.type])
    switch (change.type) {
      case 'account':
        requireValid(['manual', 'statement', 'hybrid'].includes(change.mode), 'Invalid mode')
        this.accounts.set(label(change.id), change.mode)
        break
      case 'add':
        this.add(change)
        break
      case 'edit': {
        const row = this.editable(change.id)
        let settled = change.settled
        if (row.settled && settled === undefined) {
          comparable(row.amount, change.amount)
          requireValid(row.amount.minor === change.amount.minor, 'Missing replacement settlement')
          settled = row.settled
        }
        const data = posting({ ...change, splits: change.splits === undefined ? row.splits : change.splits,
          ...(settled && { settled }) }, this.catalog)
        this.rows.set(row.id, Object.freeze({ ...row, ...data }))
        break
      }
      case 'reverse':
        this.reverse(change)
        break
      case 'receipt': {
        const row = this.entry(change.entry)
        const key = JSON.stringify([label(change.account),label(change.source)])
        requireValid(row.account === change.account && row.status === 'recorded' && !row.reversalOf
          && !this.receipts.has(key) && label(change.layout)
          && (change.reference === '' || label(change.reference)), 'Invalid import receipt')
        const { posted,amount,settled } = posting(change,this.catalog)
        const report = settled ?? amount
        requireValid((!this.sources.has(key) || row.source === change.source) && report.currency === 'SGD'
          && reporting(row).currency === 'SGD' && report.minor === reporting(row).minor,'Conflicting matched source')
        this.receipts.set(key,Object.freeze({ ...change,posted,amount,...(settled && {settled}) }))
        break
      }
      case 'detach': {
        const key = JSON.stringify([label(change.account),label(change.source)])
        const receipt = this.receipts.get(key)
        requireValid(receipt && this.entry(receipt.entry).source !== change.source, 'Not a matched receipt')
        this.receipts.delete(key)
        break
      }
      case 'unlink': {
        const left = this.entry(change.left)
        const right = this.entry(change.right)
        requireValid(left.linked === right.id && right.linked === left.id, 'Not a linked pair')
        this.rows.set(left.id,Object.freeze({ ...left, linked:null }))
        this.rows.set(right.id,Object.freeze({ ...right, linked:null }))
        break
      }
      case 'link':
        this.link(this.editable(change.left), this.editable(change.right))
        break
      case 'decide': {
        const row = this.editable(change.id)
        requireValid(actual(row) && (change.scope === 'once' || change.scope === 'remember'), 'Invalid decision')
        requireValid(change.scope === 'once' || row.signals.merchant || row.signals.payer, 'Insufficient evidence')
        this.catalog.reference(change.category)
        if (change.scope === 'remember') this.remembered.set(row.id, change.category)
        this.decisions.set(row.id, { ...change })
        break
      }
      default:
        this.catalog.apply(change)
    }
  }
}
