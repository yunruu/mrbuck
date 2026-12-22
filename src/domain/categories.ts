import { label, requireValid } from './values.ts'

export type Signals = Readonly<{ merchant?: string; payer?: string; mcc?: string }>
export type Category = Readonly<{ id: string; name: string; parent: string | null; colour: string }>
export type Classification =
  | { reason: 'review'; category: null }
  | { reason: 'once' | 'remember' | 'rule' | 'learned'; category: string }

type Rule = { type: 'rule'; id: string; match: Signals; category: string }
export type CategoryChange =
  | { type: 'category'; id: string; name: string; parent?: string | null; colour?: string | null }
  | { type: 'removeCategory'; id: string }
  | { type: 'alias'; merchant: string; canonical: string }
  | { type: 'removeAlias'; merchant: string }
  | Rule
  | { type: 'removeRule'; id: string }

export function signals(value: Signals): Signals {
  requireValid(value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every(key => ['merchant', 'payer', 'mcc'].includes(key)), 'Invalid signals')
  const { merchant, mcc, payer } = value
  if (mcc !== undefined) requireValid(typeof mcc === 'string' && /^\d{4}$/.test(mcc), 'Invalid MCC')
  return Object.freeze({
    ...(merchant !== undefined && { merchant: label(merchant) }),
    ...(payer !== undefined && { payer: label(payer) }),
    ...(mcc !== undefined && { mcc }),
  })
}

function normalize(value: string): string {
  return label(value).normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
}

function resolve(matches: Set<string>, reason: 'rule' | 'learned'): Classification {
  const [category] = matches
  return matches.size === 1 && category ? { reason, category } : { reason: 'review', category: null }
}

const defaultColour = '#C6B5FF'

export class Catalog {
  readonly categories = new Map<string, Category>()
  readonly rules = new Map<string, Readonly<Rule>>()
  readonly aliases = new Map<string, string>()
  readonly referenced = new Set<string>()

  category(id: string): Category {
    const category = this.categories.get(id)
    requireValid(category, 'Unknown category')
    return category
  }

  reference(id: string): string {
    this.category(id)
    this.referenced.add(id)
    return id
  }

  apply(change: CategoryChange): void {
    switch (change.type) {
      case 'category': {
        const id = label(change.id)
        const prior = this.categories.get(id)
        const parent = change.parent === undefined ? prior?.parent ?? null : change.parent
        if (parent !== null) {
          requireValid(parent !== id && this.category(parent).parent === null
            && !this.hasChildren(id), 'Invalid parent')
        }
        const colour = change.colour === undefined ? prior?.colour ?? defaultColour : change.colour ?? defaultColour
        requireValid(typeof colour === 'string' && /^#[a-f0-9]{6}$/i.test(colour), 'Invalid category colour')
        this.categories.set(id, Object.freeze({ id, name: label(change.name), parent, colour: colour.toUpperCase() }))
        break
      }
      case 'removeCategory':
        requireValid(!this.hasChildren(change.id) && !this.referenced.has(change.id)
          && !Array.from(this.rules.values()).some(rule => rule.category === change.id)
          && this.categories.delete(change.id), 'Missing or referenced category')
        break
      case 'alias': {
        const from = normalize(change.merchant)
        const to = normalize(change.canonical)
        requireValid(from !== to && !this.aliases.has(to)
          && !Array.from(this.aliases.values()).includes(from), 'Chained alias')
        this.aliases.set(from, to)
        break
      }
      case 'removeAlias':
        requireValid(this.aliases.delete(normalize(change.merchant)), 'Unknown alias')
        break
      case 'rule': {
        const match = signals(change.match)
        requireValid(Object.keys(match).length, 'Empty rule')
        this.category(change.category)
        this.rules.set(label(change.id), Object.freeze({ ...change, match }))
        break
      }
      case 'removeRule':
        requireValid(this.rules.delete(change.id), 'Unknown rule')
        break
      default:
        throw new RangeError('Unknown change')
    }
  }

  private hasChildren(id: string): boolean {
    return Array.from(this.categories.values()).some(category => category.parent === id)
  }

  private canonical(value: Signals): Signals {
    const merchant = value.merchant && normalize(value.merchant)
    return {
      ...(merchant && { merchant: this.aliases.get(merchant) ?? merchant }),
      ...(value.payer && { payer: normalize(value.payer) }),
      ...(value.mcc && { mcc: value.mcc }),
    }
  }

  key(value: Signals): string {
    return JSON.stringify(this.canonical(value))
  }

  partialKeys(value: Signals): string[] {
    const { merchant, payer, mcc } = this.canonical(value)
    const keys = []
    if (merchant && (payer || mcc)) keys.push(JSON.stringify({ merchant }))
    if (payer && (merchant || mcc)) keys.push(JSON.stringify({ payer }))
    if (merchant && payer && mcc) {
      keys.push(JSON.stringify({ merchant, payer }), JSON.stringify({ merchant, mcc }), JSON.stringify({ payer, mcc }))
    }
    return keys
  }

  suggest(value: Signals, learned: ReadonlyMap<string, Set<string>>): Classification {
    const target = this.canonical(signals(value))
    const matches = new Set<string>()
    for (const rule of this.rules.values()) {
      const { merchant, mcc, payer } = this.canonical(rule.match)
      if ((!merchant || target.merchant === merchant) && (!payer || target.payer === payer)
        && (!mcc || target.mcc === mcc)) matches.add(rule.category)
    }
    if (matches.size) return resolve(matches, 'rule')
    const prior = learned.get(JSON.stringify(target))
    return prior ? resolve(prior, 'learned') : { reason: 'review', category: null }
  }
}
