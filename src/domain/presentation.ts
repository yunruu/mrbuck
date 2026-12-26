import type { Category } from './categories.ts'
import type { Entry, Ledger } from './ledger.ts'
import type { Plan, Profile } from './planning/budget.ts'
import { period, sum } from './planning/goals.ts'
import { label, requireValid } from './values.ts'

export const BRAND_PALETTE = Object.freeze({
  ink: '#0A1931',
  primary: '#1A3D63',
  accent: '#4A7FA7',
  secondaryText: '#2C5278',
  surfaceTint: '#B3CFE5',
  canvas: '#F6FAFD',
  card: '#FFFFFF',
})

export const CATEGORY_STARTER_COLOURS: Readonly<Record<string, string>> = Object.freeze({
  transport: '#FFD65A',
  food: '#FFA6C9',
  health: '#87DFB8',
  shopping: '#C6B5FF',
})

export const CATEGORY_PRESET_PALETTE: readonly Readonly<{ hex: string; name: string }>[] = Object.freeze([
  { hex: '#FFD65A', name: 'Transport Yellow' },
  { hex: '#FFA6C9', name: 'Food Pink' },
  { hex: '#87DFB8', name: 'Health Mint' },
  { hex: '#C6B5FF', name: 'Shopping Lilac' },
  { hex: '#7CC6FE', name: 'Sky Blue' },
  { hex: '#FFB37C', name: 'Apricot' },
  { hex: '#4A7FA7', name: 'Harbour Blue' },
  { hex: '#1A3D63', name: 'Deep Navy' },
])

export const DEFAULT_FALLBACK_CATEGORY_COLOUR = '#C6B5FF'

export type WidgetId = 'headroom' | 'coverage' | 'quick-entry' | 'goals' | 'insights'

export interface WidgetPreference {
  readonly id: WidgetId
  readonly visible: boolean
}

export type AccountCoverageOverride =
  | { readonly status: 'confirmed'; readonly updatedAt: string }
  | { readonly status: 'no-activity'; readonly updatedAt: string }
  | { readonly status: 'snoozed'; readonly until: string; readonly updatedAt: string }
  | { readonly status: 'dismissed'; readonly updatedAt: string }

export interface UiPreferences {
  readonly version: 1
  readonly widgets: readonly WidgetPreference[]
  readonly accountCoverage: Readonly<Record<string, Readonly<Record<string, AccountCoverageOverride>>>>
}

export const DEFAULT_WIDGETS: readonly WidgetPreference[] = Object.freeze([
  { id: 'headroom', visible: true },
  { id: 'coverage', visible: true },
  { id: 'quick-entry', visible: true },
  { id: 'goals', visible: true },
  { id: 'insights', visible: true },
])

const WIDGET_IDS: readonly WidgetId[] = ['headroom', 'coverage', 'quick-entry', 'goals', 'insights']

export function createDefaultUiPreferences(): UiPreferences {
  return {
    version: 1,
    widgets: DEFAULT_WIDGETS.map((w) => ({ ...w })),
    accountCoverage: {},
  }
}

export function validateUiPreferences(input: unknown): UiPreferences {
  if (!input || typeof input !== 'object') return createDefaultUiPreferences()
  const raw = input as Partial<UiPreferences>
  const seen = new Set<WidgetId>()
  const widgets: WidgetPreference[] = []
  if (Array.isArray(raw.widgets)) {
    for (const item of raw.widgets) {
      if (!item || typeof item !== 'object') continue
      const id = (item as { id?: unknown }).id
      if (typeof id !== 'string' || !WIDGET_IDS.includes(id as WidgetId) || seen.has(id as WidgetId)) continue
      seen.add(id as WidgetId)
      const visible = id === 'headroom' ? true : Boolean((item as { visible?: unknown }).visible)
      widgets.push({ id: id as WidgetId, visible })
    }
  }
  for (const fallback of DEFAULT_WIDGETS) {
    if (!seen.has(fallback.id)) widgets.push({ ...fallback })
  }

  const accountCoverage: Record<string, Record<string, AccountCoverageOverride>> = {}
  if (raw.accountCoverage && typeof raw.accountCoverage === 'object' && !Array.isArray(raw.accountCoverage)) {
    for (const [month, accounts] of Object.entries(raw.accountCoverage)) {
      if (!/^\d{4}-\d{2}$/.test(month) || !accounts || typeof accounts !== 'object' || Array.isArray(accounts)) {
        continue
      }
      const monthMap: Record<string, AccountCoverageOverride> = {}
      for (const [account, override] of Object.entries(accounts as Record<string, unknown>)) {
        if (!account.trim() || !override || typeof override !== 'object') continue
        const o = override as Record<string, unknown>
        const updatedAt = typeof o.updatedAt === 'string' && !Number.isNaN(Date.parse(o.updatedAt))
          ? o.updatedAt
          : null
        if (!updatedAt) continue
        if (o.status === 'confirmed' || o.status === 'no-activity' || o.status === 'dismissed') {
          monthMap[account] = { status: o.status, updatedAt }
        } else if (o.status === 'snoozed' && typeof o.until === 'string' && !Number.isNaN(Date.parse(o.until))) {
          monthMap[account] = { status: 'snoozed', until: o.until, updatedAt }
        }
      }
      if (Object.keys(monthMap).length > 0) accountCoverage[month] = monthMap
    }
  }

  return { version: 1, widgets, accountCoverage }
}

export function moveWidget(prefs: UiPreferences, id: WidgetId, delta: -1 | 1): UiPreferences {
  const index = prefs.widgets.findIndex((w) => w.id === id)
  if (index === -1) return prefs
  const nextIndex = index + delta
  if (nextIndex < 0 || nextIndex >= prefs.widgets.length) return prefs
  const next = prefs.widgets.map((w) => ({ ...w }))
  const [moved] = next.splice(index, 1)
  if (!moved) return prefs
  next.splice(nextIndex, 0, moved)
  return { ...prefs, widgets: next }
}

export function toggleWidget(prefs: UiPreferences, id: WidgetId, visible: boolean): UiPreferences {
  if (id === 'headroom') return prefs
  return {
    ...prefs,
    widgets: prefs.widgets.map((w) => (w.id === id ? { ...w, visible } : { ...w })),
  }
}

export function resetWidgetPreferences(prefs: UiPreferences): UiPreferences {
  return {
    ...prefs,
    widgets: DEFAULT_WIDGETS.map((w) => ({ ...w })),
  }
}

export function setAccountCoverageOverride(
  prefs: UiPreferences,
  month: string,
  account: string,
  override: AccountCoverageOverride | null,
): UiPreferences {
  period(month)
  label(account)
  const nextCoverage: Record<string, Record<string, AccountCoverageOverride>> = {}
  for (const [m, map] of Object.entries(prefs.accountCoverage)) {
    nextCoverage[m] = { ...map }
  }
  const monthMap = { ...(nextCoverage[month] ?? {}) }
  if (override === null) {
    delete monthMap[account]
  } else {
    monthMap[account] = override
  }
  if (Object.keys(monthMap).length > 0) {
    nextCoverage[month] = monthMap
  } else {
    delete nextCoverage[month]
  }
  return { ...prefs, accountCoverage: nextCoverage }
}

export function normalizeHexColour(hex: string): string {
  const trimmed = hex.trim().toUpperCase()
  requireValid(/^#[0-9A-F]{6}$/.test(trimmed), 'Invalid hex colour')
  return trimmed
}

function channelLuminance(byte: number): number {
  const c = byte / 255
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

export function relativeLuminance(hex: string): number {
  const normalized = normalizeHexColour(hex)
  const r = parseInt(normalized.slice(1, 3), 16)
  const g = parseInt(normalized.slice(3, 5), 16)
  const b = parseInt(normalized.slice(5, 7), 16)
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b)
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA)
  const lumB = relativeLuminance(hexB)
  const lighter = Math.max(lumA, lumB)
  const darker = Math.min(lumA, lumB)
  return (lighter + 0.05) / (darker + 0.05)
}

export interface ColourAccessibility {
  readonly colour: string
  readonly contrastOnSurface: number
  readonly contrastOnCanvas: number
  readonly needsOutline: boolean
  readonly outlineColour: string
  readonly textOnFill: string
  readonly textContrastOnFill: number
}

export function evaluateColourAccessibility(
  hex: string,
  surface: string = BRAND_PALETTE.card,
  canvas: string = BRAND_PALETTE.canvas,
): ColourAccessibility {
  const colour = normalizeHexColour(hex)
  const contrastOnSurface = contrastRatio(colour, surface)
  const contrastOnCanvas = contrastRatio(colour, canvas)
  const needsOutline = Math.min(contrastOnSurface, contrastOnCanvas) < 3.0
  const outlineColour = needsOutline ? BRAND_PALETTE.ink : colour

  const inkContrast = contrastRatio(BRAND_PALETTE.ink, colour)
  const canvasContrast = contrastRatio(BRAND_PALETTE.canvas, colour)
  let textOnFill: string
  let textContrastOnFill: number

  if (inkContrast >= 4.5 && inkContrast >= canvasContrast) {
    textOnFill = BRAND_PALETTE.ink
    textContrastOnFill = inkContrast
  } else if (canvasContrast >= 4.5) {
    textOnFill = BRAND_PALETTE.canvas
    textContrastOnFill = canvasContrast
  } else {
    const blackContrast = contrastRatio('#000000', colour)
    const whiteContrast = contrastRatio('#FFFFFF', colour)
    if (blackContrast >= whiteContrast) {
      textOnFill = '#000000'
      textContrastOnFill = blackContrast
    } else {
      textOnFill = '#FFFFFF'
      textContrastOnFill = whiteContrast
    }
  }

  return {
    colour,
    contrastOnSurface,
    contrastOnCanvas,
    needsOutline,
    outlineColour,
    textOnFill,
    textContrastOnFill,
  }
}

export function defaultCategoryColour(categoryId: string): string {
  const key = categoryId.trim().toLowerCase()
  return CATEGORY_STARTER_COLOURS[key] ?? DEFAULT_FALLBACK_CATEGORY_COLOUR
}

export type CategoryPattern = 'solid' | 'diagonal' | 'dots' | 'cross' | 'vertical' | 'horizontal' | 'rings' | 'chevron'

const SYMBOLS: readonly string[] = ['●', '▲', '■', '◆', '✚', '★', '▼', '⬟']
const PATTERNS: readonly CategoryPattern[] = ['diagonal', 'dots', 'cross', 'vertical', 'horizontal', 'rings', 'chevron', 'solid']

const STARTER_SYMBOLS: Readonly<Record<string, { symbol: string; pattern: CategoryPattern }>> = Object.freeze({
  transport: { symbol: '▲', pattern: 'diagonal' },
  food: { symbol: '●', pattern: 'dots' },
  health: { symbol: '✚', pattern: 'cross' },
  shopping: { symbol: '◆', pattern: 'vertical' },
  bills: { symbol: '■', pattern: 'horizontal' },
  salary: { symbol: '★', pattern: 'rings' },
})

function hashId(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export interface CategoryVisual {
  readonly id: string
  readonly name: string
  readonly parent: string | null
  readonly colour: string
  readonly symbol: string
  readonly pattern: CategoryPattern
  readonly accessibility: ColourAccessibility
  readonly defaultColour: string
  readonly isCustomColour: boolean
}

export function categoryPresentation(category: Category): CategoryVisual {
  const preset = STARTER_SYMBOLS[category.id.toLowerCase()]
  const hashed = hashId(category.id)
  const symbol = preset?.symbol ?? SYMBOLS[hashed % SYMBOLS.length]!
  const pattern = preset?.pattern ?? PATTERNS[(hashed >>> 3) % PATTERNS.length]!
  const accessibility = evaluateColourAccessibility(category.colour)
  const starter = defaultCategoryColour(category.id)
  return {
    id: category.id,
    name: category.name,
    parent: category.parent,
    colour: accessibility.colour,
    symbol,
    pattern,
    accessibility,
    defaultColour: starter,
    isCustomColour: accessibility.colour !== starter,
  }
}

export function uncategorisedPresentation(): CategoryVisual {
  return {
    id: '__uncategorised__',
    name: 'Needs review',
    parent: null,
    colour: BRAND_PALETTE.surfaceTint,
    symbol: '?',
    pattern: 'cross',
    accessibility: evaluateColourAccessibility(BRAND_PALETTE.surfaceTint),
    defaultColour: BRAND_PALETTE.surfaceTint,
    isCustomColour: false,
  }
}

export function formatSgd(minor: number, options?: { readonly signed?: boolean }): string {
  const safe = Number.isSafeInteger(minor) ? minor : Math.round(minor)
  const negative = safe < 0
  const abs = Math.abs(safe)
  const dollars = Math.floor(abs / 100)
  const cents = String(abs % 100).padStart(2, '0')
  const grouped = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const prefix = negative ? '−' : options?.signed && safe > 0 ? '+' : ''
  return `${prefix}S$${grouped}.${cents}`
}

export interface CashFlowCategorySlice {
  readonly categoryId: string
  readonly name: string
  readonly minor: number
  readonly sharePct: number
  readonly colour: string
  readonly symbol: string
  readonly pattern: CategoryPattern
  readonly accessibility: ColourAccessibility
  readonly entryCount: number
}

export interface CashFlowBreakdown {
  readonly month: string
  readonly inflows: {
    readonly totalMinor: number
    readonly byCategory: readonly CashFlowCategorySlice[]
  }
  readonly outflows: {
    readonly totalMinor: number
    readonly byCategory: readonly CashFlowCategorySlice[]
  }
  readonly netMinor: number
  readonly predictedCount: number
  readonly linkedTransferPairs: number
  readonly pendingNonSgdCount: number
  readonly uncategorisedCount: number
}

function isMonthActual(row: Entry, month: string): boolean {
  return row.status === 'recorded' && row.linked === null && row.posted.startsWith(month + '-')
}

export function cashFlowBreakdown(ledger: Ledger, month: string): CashFlowBreakdown {
  period(month)
  const inflowBuckets = new Map<string, { minor: number; count: number }>()
  const outflowBuckets = new Map<string, { minor: number; count: number }>()
  let inflowTotal = 0
  let outflowTotal = 0
  let predictedCount = 0
  let pendingNonSgdCount = 0
  let uncategorisedCount = 0
  const linkedPairs = new Set<string>()

  const bump = (map: Map<string, { minor: number; count: number }>, categoryId: string, minor: number) => {
    const existing = map.get(categoryId) ?? { minor: 0, count: 0 }
    map.set(categoryId, { minor: sum([existing.minor, minor]), count: existing.count + 1 })
  }

  for (const row of ledger.entries()) {
    if (!row.posted.startsWith(month + '-')) continue
    if (row.status === 'predicted') {
      predictedCount++
      continue
    }
    if (row.linked !== null) {
      const pairKey = row.id < row.linked ? `${row.id}|${row.linked}` : `${row.linked}|${row.id}`
      linkedPairs.add(pairKey)
      continue
    }
    if (!isMonthActual(row, month)) continue

    const reporting = row.settled ?? row.amount
    if (reporting.currency !== 'SGD') {
      pendingNonSgdCount++
      continue
    }

    const peer = row.reversalOf ?? row.reversedBy
    if (peer && ledger.entry(peer).posted.startsWith(month + '-')) continue

    const original = row.reversalOf ? ledger.entry(row.reversalOf) : row
    const originalSign = (original.settled ?? original.amount).minor > 0 ? 1 : -1

    const parts = row.splits.length > 0
      ? row.splits.map((s) => ({ categoryId: s.category, minor: s.minor }))
      : [{ categoryId: ledger.classification(row.id).category ?? '__uncategorised__', minor: reporting.minor }]

    for (const part of parts) {
      if (part.categoryId === '__uncategorised__') uncategorisedCount++
      if (originalSign > 0) {
        inflowTotal = sum([inflowTotal, part.minor])
        bump(inflowBuckets, part.categoryId, part.minor)
      } else {
        outflowTotal = sum([outflowTotal, -part.minor])
        bump(outflowBuckets, part.categoryId, -part.minor)
      }
    }
  }

  const toSlices = (
    buckets: Map<string, { minor: number; count: number }>,
    totalMinor: number,
  ): CashFlowCategorySlice[] => {
    const categories = new Map(ledger.categories().map((c) => [c.id, c]))
    return Array.from(buckets.entries())
      .filter(([, value]) => value.minor > 0)
      .sort((a, b) => b[1].minor - a[1].minor || a[0].localeCompare(b[0]))
      .map(([categoryId, value]) => {
        const cat = categories.get(categoryId)
        const vis = cat ? categoryPresentation(cat) : uncategorisedPresentation()
        return {
          categoryId,
          name: vis.name,
          minor: value.minor,
          sharePct: totalMinor > 0 ? Math.round((value.minor / totalMinor) * 1000) / 10 : 0,
          colour: vis.colour,
          symbol: vis.symbol,
          pattern: vis.pattern,
          accessibility: vis.accessibility,
          entryCount: value.count,
        }
      })
  }

  return {
    month,
    inflows: {
      totalMinor: inflowTotal,
      byCategory: toSlices(inflowBuckets, inflowTotal),
    },
    outflows: {
      totalMinor: outflowTotal,
      byCategory: toSlices(outflowBuckets, outflowTotal),
    },
    netMinor: sum([inflowTotal, -outflowTotal]),
    predictedCount,
    linkedTransferPairs: linkedPairs.size,
    pendingNonSgdCount,
    uncategorisedCount,
  }
}

export type AccountCoverageState =
  | 'complete'
  | 'confirmed-records'
  | 'confirmed-no-activity'
  | 'needs-import'
  | 'needs-confirmation'
  | 'has-unresolved'
  | 'snoozed'
  | 'dismissed'

export interface AccountCoverageItem {
  readonly account: string
  readonly mode: 'manual' | 'statement' | 'hybrid'
  readonly state: AccountCoverageState
  readonly complete: boolean
  readonly reminderVisible: boolean
  readonly entryCount: number
  readonly importReceiptCount: number
  readonly unresolvedCount: number
  readonly pendingSettlementCount: number
  readonly latestPosted: string | null
  readonly canConfirmNoActivity: boolean
  readonly snoozedUntil: string | null
  readonly summary: string
}

export interface CoverageProjection {
  readonly month: string
  readonly accounts: readonly AccountCoverageItem[]
  readonly completeCount: number
  readonly incompleteCount: number
  readonly reminderCount: number
  readonly isProvisional: boolean
  readonly canDisplayAsConfirmedCash: false
  readonly provisionalReasons: readonly string[]
}

export function evaluateAccountCoverage(
  ledger: Ledger,
  plan: Plan | null,
  month: string,
  prefs: UiPreferences,
  nowMs: number,
  profile: Profile | null = null,
): CoverageProjection {
  period(month)
  const entries = ledger.entries()
  const receipts = ledger.importReceipts()
  const reviewSet = new Set(ledger.reviewQueue())
  const pendingSet = new Set(ledger.missingSettlements())
  const monthOverrides = prefs.accountCoverage[month] ?? {}

  const accounts: AccountCoverageItem[] = Array.from(ledger.accountModes().entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([account, mode]) => {
      const accountMonthEntries = entries.filter(
        (row) => row.account === account && row.status === 'recorded' && row.posted.startsWith(month + '-'),
      )
      const accountMonthReceipts = receipts.filter(
        (r) => r.account === account && r.posted.startsWith(month + '-'),
      )
      const unresolvedCount = accountMonthEntries.filter((row) => reviewSet.has(row.id)).length
      const pendingSettlementCount = accountMonthEntries.filter((row) => pendingSet.has(row.id)).length
      const latestPosted = accountMonthEntries.map((r) => r.posted).sort().at(-1) ?? null
      const override = monthOverrides[account]
      const canConfirmNoActivity = accountMonthEntries.length === 0

      let state: AccountCoverageState
      let complete = false
      let reminderVisible = true
      let snoozedUntil: string | null = null
      let summary = ''

      if (unresolvedCount > 0 || pendingSettlementCount > 0) {
        state = 'has-unresolved'
        complete = false
        reminderVisible = true
        summary = unresolvedCount > 0
          ? `${unresolvedCount} item${unresolvedCount === 1 ? '' : 's'} need category review`
          : `${pendingSettlementCount} foreign transaction${pendingSettlementCount === 1 ? '' : 's'} missing SGD settlement`
      } else if (override?.status === 'confirmed') {
        state = 'confirmed-records'
        complete = true
        reminderVisible = false
        summary = accountMonthEntries.length > 0
          ? `Records confirmed (${accountMonthEntries.length} posted)`
          : 'Records confirmed for this month'
      } else if (override?.status === 'no-activity' && canConfirmNoActivity) {
        state = 'confirmed-no-activity'
        complete = true
        reminderVisible = false
        summary = 'Confirmed no activity this month'
      } else if (override?.status === 'snoozed' && Date.parse(override.until) > nowMs) {
        state = 'snoozed'
        complete = false
        reminderVisible = false
        snoozedUntil = override.until
        summary = `Reminder deferred until ${override.until.slice(0, 10)} (still incomplete)`
      } else if (override?.status === 'dismissed') {
        state = 'dismissed'
        complete = false
        reminderVisible = false
        summary = 'Reminder dismissed for this month (still incomplete)'
      } else if (accountMonthReceipts.length > 0 && mode === 'statement') {
        state = 'complete'
        complete = true
        reminderVisible = false
        summary = `Statement imported (${accountMonthReceipts.length} row${accountMonthReceipts.length === 1 ? '' : 's'})`
      } else if (mode === 'statement' || mode === 'hybrid') {
        state = 'needs-import'
        complete = false
        reminderVisible = true
        summary = accountMonthReceipts.length > 0
          ? 'Statement imported — confirm hybrid manual entries'
          : 'No statement imported for this month yet'
      } else {
        state = 'needs-confirmation'
        complete = false
        reminderVisible = true
        summary = accountMonthEntries.length > 0
          ? `${accountMonthEntries.length} manual entr${accountMonthEntries.length === 1 ? 'y' : 'ies'} — confirm completeness`
          : 'No manual entries yet — confirm records or no activity'
      }

      return {
        account,
        mode,
        state,
        complete,
        reminderVisible,
        entryCount: accountMonthEntries.length,
        importReceiptCount: accountMonthReceipts.length,
        unresolvedCount,
        pendingSettlementCount,
        latestPosted,
        canConfirmNoActivity,
        snoozedUntil,
        summary,
      }
    })

  const completeCount = accounts.filter((a) => a.complete).length
  const incompleteCount = accounts.length - completeCount
  const reminderCount = accounts.filter((a) => a.reminderVisible).length

  const hasEstimatedFacts = profile !== null
    ? [...(profile.incomes ?? []), ...(profile.commitments ?? [])].some((f) => f.status === 'estimated')
    : false
  const planOnlyInactiveUnconfirmed = plan !== null
    && plan.provisional
    && plan.missing.length === 0
    && !hasEstimatedFacts
    && plan.accounts.some((a) => !a.activity)
    && incompleteCount === 0

  const provisionalReasons: string[] = []
  if (accounts.length === 0) provisionalReasons.push('No accounts added yet')
  if (incompleteCount > 0) {
    provisionalReasons.push(`${incompleteCount} account${incompleteCount === 1 ? '' : 's'} not yet confirmed for ${month}`)
  }
  if (!plan) {
    provisionalReasons.push('No approved budget plan for this month yet')
  } else {
    if (plan.missing.length > 0) provisionalReasons.push(`Missing ${plan.missing.join(', ')}`)
    if (hasEstimatedFacts) provisionalReasons.push('Plan includes estimated income or commitments')
    else if (plan.provisional && plan.missing.length === 0 && !planOnlyInactiveUnconfirmed && incompleteCount === 0) {
      provisionalReasons.push('Plan includes estimated income or commitments')
    }
  }

  const isProvisional = provisionalReasons.length > 0 || (plan ? (plan.provisional && !planOnlyInactiveUnconfirmed) : true)

  return {
    month,
    accounts,
    completeCount,
    incompleteCount,
    reminderCount,
    isProvisional,
    // Binding invariant (DASH-02 / PRD Journey 4): Headroom is always a planning estimate, never confirmed cash.
    canDisplayAsConfirmedCash: false,
    provisionalReasons,
  }
}
