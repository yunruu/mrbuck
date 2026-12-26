import { describe, expect, it } from 'vitest'
import { Ledger } from '../src/domain/ledger.ts'
import { propose } from '../src/domain/planning/budget.ts'
import { money } from '../src/domain/values.ts'
import {
  BRAND_PALETTE,
  CATEGORY_STARTER_COLOURS,
  DEFAULT_WIDGETS,
  budgetReviewProjection,
  categoryPresentation,
  cashFlowBreakdown,
  contrastRatio,
  createDefaultUiPreferences,
  defaultCategoryColour,
  evaluateAccountCoverage,
  evaluateColourAccessibility,
  formatMoney,
  formatSgd,
  moveWidget,
  resetWidgetPreferences,
  toggleWidget,
  validateUiPreferences,
} from '../src/domain/presentation.ts'
import { LedgerVault } from '../src/adapters/storage/ledger-vault.ts'
import { openReplica } from '../src/adapters/replication/replica.ts'
import { UiPrefsVault } from '../src/adapters/storage/ui-prefs-vault.ts'
import { LibsodiumCryptoEngine } from '../src/adapters/crypto/libsodium-crypto.ts'
import { MemoryVaultStorage } from '../src/adapters/storage/memory-vault-storage.ts'
import { VaultService } from '../src/vault/vault-service.ts'
import { FakeClock, TEST_FAST_KDF_PARAMS } from './helpers/fixtures.ts'

describe('Phase 8 portable presentation domain (UX-01, UX-02, DASH-01, DASH-02)', () => {
  it('computes WCAG relative luminance contrast accurately for brand tokens and low-contrast category colours', () => {
    expect(contrastRatio(BRAND_PALETTE.ink, BRAND_PALETTE.canvas)).toBeGreaterThanOrEqual(16.7)
    expect(contrastRatio(BRAND_PALETTE.primary, BRAND_PALETTE.canvas)).toBeGreaterThanOrEqual(10.5)
    expect(contrastRatio(BRAND_PALETTE.accent, BRAND_PALETTE.canvas)).toBeGreaterThanOrEqual(4.05)
    expect(contrastRatio(BRAND_PALETTE.secondaryText, BRAND_PALETTE.canvas)).toBeGreaterThanOrEqual(4.5)

    // PRD yellow #FFD65A and near-white #FFFFF0 both fall below 3:1 graphic contrast on white/canvas
    const yellow = evaluateColourAccessibility('#FFD65A')
    expect(yellow.needsOutline).toBe(true)
    expect(yellow.outlineColour).toBe(BRAND_PALETTE.ink)
    expect(contrastRatio(yellow.textOnFill, '#FFD65A')).toBeGreaterThanOrEqual(4.5)

    const nearWhite = evaluateColourAccessibility('#F6FAFD')
    expect(nearWhite.needsOutline).toBe(true)
    expect(nearWhite.contrastOnSurface).toBeLessThan(3)
    expect(contrastRatio(nearWhite.textOnFill, '#F6FAFD')).toBeGreaterThanOrEqual(4.5)

    // Dark navy #1A3D63 exceeds 3:1 against canvas and tintSoft and gets light text on fill
    const dark = evaluateColourAccessibility('#1A3D63')
    expect(dark.needsOutline).toBe(false)
    expect(dark.textOnFill).toBe(BRAND_PALETTE.canvas)
    expect(contrastRatio(dark.textOnFill, '#1A3D63')).toBeGreaterThanOrEqual(4.5)

    // Mid-tone #6B8EAD passes 3:1 on #FFFFFF/#F6FAFD but falls below 3:1 on #E6F0F8 planned-bar track -> needsOutline
    const midTone = evaluateColourAccessibility('#6B8EAD')
    expect(midTone.contrastOnSurface).toBeGreaterThanOrEqual(3)
    expect(midTone.contrastOnTintSoft).toBeLessThan(3)
    expect(midTone.needsOutline).toBe(true)
  })

  it('gives distinct non-colour symbols/patterns even when two categories share identical colours, and resets starter vs custom colours', () => {
    expect(defaultCategoryColour('transport')).toBe(CATEGORY_STARTER_COLOURS.transport)
    expect(defaultCategoryColour('food')).toBe(CATEGORY_STARTER_COLOURS.food)
    expect(defaultCategoryColour('health')).toBe(CATEGORY_STARTER_COLOURS.health)
    expect(defaultCategoryColour('shopping')).toBe(CATEGORY_STARTER_COLOURS.shopping)
    expect(defaultCategoryColour('bills')).toBe(CATEGORY_STARTER_COLOURS.bills)
    expect(defaultCategoryColour('salary')).toBe(CATEGORY_STARTER_COLOURS.salary)
    expect(defaultCategoryColour('custom-coffee')).toBe('#C6B5FF')

    const ledger = new Ledger([
      { type: 'category', id: 'food', name: 'Food & Dining', colour: '#FFD65A' },
      { type: 'category', id: 'transport', name: 'Transport', colour: '#FFD65A' },
      { type: 'account', id: 'DBS Multiplier', mode: 'statement' },
      {
        type: 'add',
        id: 'tx-1',
        account: 'DBS Multiplier',
        status: 'recorded',
        posted: '2026-12-03',
        amount: money(-1250),
        signals: { merchant: 'Hawker Centre' },
      },
      { type: 'decide', id: 'tx-1', category: 'food', scope: 'once' },
      {
        type: 'add',
        id: 'tx-2',
        account: 'DBS Multiplier',
        status: 'recorded',
        posted: '2026-12-04',
        amount: money(-420),
        signals: { merchant: 'SimplyGo MRT' },
      },
      { type: 'decide', id: 'tx-2', category: 'transport', scope: 'once' },
    ])

    const a = categoryPresentation(ledger.category('food'))
    const b = categoryPresentation(ledger.category('transport'))
    expect(a.colour).toBe('#FFD65A')
    expect(b.colour).toBe('#FFD65A')
    // Must not collapse or aggregate by colour; each category keeps its own ID, label and distinct symbol/pattern
    expect(a.symbol !== b.symbol || a.pattern !== b.pattern).toBe(true)

    const flow = cashFlowBreakdown(ledger, '2026-12')
    expect(flow.outflows.totalMinor).toBe(1670)
    expect(flow.outflows.byCategory.map((item) => [item.categoryId, item.minor])).toEqual([
      ['food', 1250],
      ['transport', 420],
    ])
  })

  it('tracks inflows and outflows separately while excluding linked transfers and predicted entries from actuals', () => {
    const ledger = new Ledger([
      { type: 'category', id: 'food', name: 'Food', colour: '#FFA6C9' },
      { type: 'category', id: 'salary', name: 'Salary', colour: '#87DFB8' },
      { type: 'account', id: 'DBS', mode: 'statement' },
      { type: 'account', id: 'OCBC', mode: 'manual' },
      { type: 'add', id: 'in-1', account: 'DBS', status: 'recorded', posted: '2026-12-01', amount: money(400000), signals: { payer: 'Employer' } },
      { type: 'decide', id: 'in-1', category: 'salary', scope: 'once' },
      { type: 'add', id: 'out-1', account: 'DBS', status: 'recorded', posted: '2026-12-05', amount: money(-8000), signals: { merchant: 'Bistro' } },
      { type: 'decide', id: 'out-1', category: 'food', scope: 'once' },
      { type: 'add', id: 'pred-1', account: 'DBS', status: 'predicted', posted: '2026-12-20', amount: money(-5000), signals: { merchant: 'Predicted Gym' } },
      { type: 'add', id: 'tr-1', account: 'DBS', status: 'recorded', posted: '2026-12-06', amount: money(-100000), signals: { merchant: 'Own transfer' } },
      { type: 'add', id: 'tr-2', account: 'OCBC', status: 'recorded', posted: '2026-12-06', amount: money(100000), signals: { merchant: 'Own transfer' } },
      { type: 'link', left: 'tr-1', right: 'tr-2' },
    ])

    const flow = cashFlowBreakdown(ledger, '2026-12')
    expect(flow.inflows.totalMinor).toBe(400000)
    expect(flow.outflows.totalMinor).toBe(8000)
    expect(flow.netMinor).toBe(392000)
    expect(flow.predictedCount).toBe(1)
    expect(flow.linkedTransferPairs).toBe(1)
    expect(flow.inflows.byCategory[0]?.colour).toBe('#87DFB8')
    expect(flow.outflows.byCategory[0]?.colour).toBe('#FFA6C9')
  })

  it('enforces per-account coverage states and guarantees zero incomplete cases appear as confirmed cash (DASH-02)', () => {
    const ledger = new Ledger([
      { type: 'category', id: 'food', name: 'Food', colour: '#FFA6C9' },
      { type: 'account', id: 'DBS Savings', mode: 'statement' },
      { type: 'account', id: 'UOB Card', mode: 'hybrid' },
      { type: 'account', id: 'Cash Wallet', mode: 'manual' },
      {
        type: 'add',
        id: 'e1',
        account: 'DBS Savings',
        status: 'recorded',
        posted: '2026-12-10',
        amount: money(-4500),
        signals: { merchant: 'NTUC' },
      },
      { type: 'decide', id: 'e1', category: 'food', scope: 'once' },
    ])
    const profile = {
      incomes: [{ id: 'Salary', kind: 'fixed' as const, amount: 400000, status: 'confirmed' as const }],
      commitments: [],
      goals: [],
      budgets: [{ id: 'food', amount: 40000, roll: true }],
    }
    const plan = propose(ledger, '2026-12', profile)

    // Initially UOB Card & Cash Wallet have no activity and DBS Savings has no statement import receipt or confirmation
    const initial = evaluateAccountCoverage(ledger, plan, '2026-12', createDefaultUiPreferences(), Date.parse('2026-12-15T00:00:00Z'), profile)
    expect(initial.isProvisional).toBe(true)
    expect(initial.canDisplayAsConfirmedCash).toBe(false)
    expect(initial.incompleteCount).toBe(3)
    expect(initial.accounts.find((a) => a.account === 'DBS Savings')?.state).toBe('needs-import')
    expect(initial.accounts.find((a) => a.account === 'UOB Card')?.state).toBe('needs-import')
    expect(initial.accounts.find((a) => a.account === 'Cash Wallet')?.state).toBe('needs-confirmation')

    // Snoozing or dismissing a reminder hides the nag banner for that account but NEVER marks coverage complete
    const snoozedPrefs = validateUiPreferences({
      ...createDefaultUiPreferences(),
      accountCoverage: {
        '2026-12': {
          'DBS Savings': { status: 'confirmed', updatedAt: '2026-12-15T00:00:00Z' },
          'UOB Card': { status: 'snoozed', until: '2026-12-22T00:00:00Z', updatedAt: '2026-12-15T00:00:00Z' },
          'Cash Wallet': { status: 'dismissed', updatedAt: '2026-12-15T00:00:00Z' },
        },
      },
    })
    const snoozed = evaluateAccountCoverage(ledger, plan, '2026-12', snoozedPrefs, Date.parse('2026-12-16T00:00:00Z'))
    expect(snoozed.isProvisional).toBe(true)
    expect(snoozed.canDisplayAsConfirmedCash).toBe(false)
    expect(snoozed.incompleteCount).toBe(2)
    expect(snoozed.accounts.find((a) => a.account === 'UOB Card')?.state).toBe('snoozed')
    expect(snoozed.accounts.find((a) => a.account === 'Cash Wallet')?.state).toBe('dismissed')

    // Confirming records + confirming no activity resolves coverage gaps, yet headroom remains a planning figure
    const confirmedPrefs = validateUiPreferences({
      ...createDefaultUiPreferences(),
      accountCoverage: {
        '2026-12': {
          'DBS Savings': { status: 'confirmed', updatedAt: '2026-12-15T00:00:00Z' },
          'UOB Card': { status: 'no-activity', updatedAt: '2026-12-15T00:00:00Z' },
          'Cash Wallet': { status: 'no-activity', updatedAt: '2026-12-15T00:00:00Z' },
        },
      },
    })
    const confirmed = evaluateAccountCoverage(ledger, plan, '2026-12', confirmedPrefs, Date.parse('2026-12-16T00:00:00Z'), profile)
    expect(confirmed.incompleteCount).toBe(0)
    expect(confirmed.isProvisional).toBe(false)
    expect(confirmed.canDisplayAsConfirmedCash).toBe(false)

    // Expired snooze re-surfaces as incomplete reminder
    const expiredSnooze = evaluateAccountCoverage(ledger, plan, '2026-12', snoozedPrefs, Date.parse('2026-12-25T00:00:00Z'), profile)
    expect(expiredSnooze.accounts.find((a) => a.account === 'UOB Card')?.state).toBe('needs-import')
    expect(expiredSnooze.accounts.find((a) => a.account === 'UOB Card')?.reminderVisible).toBe(true)

    // Stale plan (reassess = true) forces provisional even when all accounts were confirmed
    const stalePlan = evaluateAccountCoverage(ledger, plan, '2026-12', confirmedPrefs, Date.parse('2026-12-16T00:00:00Z'), profile, true)
    expect(stalePlan.isProvisional).toBe(true)

    // Unresolved entry takes precedence over a prior confirmed override
    const withUnresolved = new Ledger(
      [
        {
          type: 'add',
          id: 'e-unresolved',
          account: 'DBS Savings',
          status: 'recorded',
          posted: '2026-12-12',
          amount: money(-900),
          signals: { merchant: 'Mystery Shop' },
        },
      ],
      ledger,
    )
    const unresolvedCov = evaluateAccountCoverage(withUnresolved, plan, '2026-12', confirmedPrefs, Date.parse('2026-12-16T00:00:00Z'), profile)
    expect(unresolvedCov.accounts.find((a) => a.account === 'DBS Savings')?.state).toBe('has-unresolved')
    expect(unresolvedCov.isProvisional).toBe(true)
  })

  it('distinguishes fixed commitments from flexible budgets in budgetReviewProjection and handles splits/reversals/non-SGD in cashFlowBreakdown', () => {
    const ledger = new Ledger([
      { type: 'category', id: 'bills', name: 'Bills', colour: '#4A7FA7' },
      { type: 'category', id: 'food', name: 'Food', colour: '#FFA6C9' },
      { type: 'category', id: 'transport', name: 'Transport', colour: '#FFD65A' },
      { type: 'account', id: 'DBS', mode: 'manual' },
      { type: 'add', id: 'bill-1', account: 'DBS', status: 'recorded', posted: '2026-12-02', amount: money(-150000), signals: { merchant: 'Rent' } },
      { type: 'decide', id: 'bill-1', category: 'bills', scope: 'once' },
      {
        type: 'add',
        id: 'split-1',
        account: 'DBS',
        status: 'recorded',
        posted: '2026-12-05',
        amount: money(-5000),
        splits: [
          { category: 'food', minor: -3000 },
          { category: 'transport', minor: -2000 },
        ],
      },
      { type: 'add', id: 'fx-1', account: 'DBS', status: 'recorded', posted: '2026-12-06', amount: money(-2500, 'USD', 2), signals: { merchant: 'Cloud' } },
      { type: 'add', id: 'nov-1', account: 'DBS', status: 'recorded', posted: '2026-11-28', amount: money(-4000), signals: { merchant: 'Shoes' } },
      { type: 'decide', id: 'nov-1', category: 'transport', scope: 'once' },
      { type: 'reverse', id: 'dec-rev', original: 'nov-1', posted: '2026-12-03' },
    ])
    const profile = {
      incomes: [{ id: 'Salary', kind: 'fixed' as const, amount: 400000, status: 'confirmed' as const }],
      commitments: [{ id: 'bills', amount: 160000, status: 'confirmed' as const }],
      budgets: [{ id: 'food', amount: 40000, roll: true }],
      goals: [],
    }
    const plan = propose(ledger, '2026-12', profile)
    const rows = budgetReviewProjection(ledger, plan, profile, '2026-12')
    const billsRow = rows.find((r) => r.visual.id === 'bills')
    expect(billsRow?.kind).toBe('commitment')
    expect(billsRow?.planned).toBe(160000)
    expect(billsRow?.spent).toBe(150000)
    expect(billsRow?.over).toBe(false)

    const flow = cashFlowBreakdown(ledger, '2026-12')
    expect(flow.pendingNonSgdCount).toBe(1)
    expect(flow.outflows.byCategory.find((s) => s.categoryId === 'food')?.minor).toBe(3000)
    // Cross-month reversal (-4000 reversed in Dec -> -2000 net on transport) is preserved cleanly
    expect(flow.outflows.byCategory.find((s) => s.categoryId === 'transport')?.minor).toBe(-2000)
    expect(formatMoney(money(-2500, 'USD', 2), { signed: true })).toBe('USD −25.00 (unsettled)')
  })

  it('reorders, hides, and resets dashboard widgets cleanly while keeping spending headroom pinned first', () => {
    const prefs = createDefaultUiPreferences()
    expect(prefs.widgets.map((w) => w.id)).toEqual(DEFAULT_WIDGETS.map((w) => w.id))
    // Headroom cannot move off index 0
    expect(moveWidget(prefs, 'headroom', 1).widgets[0]?.id).toBe('headroom')
    expect(moveWidget(prefs, 'coverage', -1).widgets[0]?.id).toBe('headroom')
    const moved = moveWidget(prefs, 'goals', -1)
    expect(moved.widgets[2]?.id).toBe('goals')
    const toggled = toggleWidget(moved, 'insights', false)
    expect(toggled.widgets.find((w) => w.id === 'insights')?.visible).toBe(false)
    // Headroom cannot be hidden so spending-first invariant holds
    const tryHideHeadroom = toggleWidget(toggled, 'headroom', false)
    expect(tryHideHeadroom.widgets.find((w) => w.id === 'headroom')?.visible).toBe(true)
    expect(resetWidgetPreferences(tryHideHeadroom).widgets).toEqual(DEFAULT_WIDGETS)
  })

  it('formats integer SGD minor units deterministically without floating point drift', () => {
    expect(formatSgd(0)).toBe('S$0.00')
    expect(formatSgd(100000)).toBe('S$1,000.00')
    expect(formatSgd(-8002)).toBe('−S$80.02')
    expect(formatSgd(100000, { signed: true })).toBe('+S$1,000.00')
  })

  it('persists UI preferences encrypted in VaultService and restores cleanly across lock/unlock', async () => {
    const clock = new FakeClock('2026-12-26T00:00:00.000Z')
    const crypto = new LibsodiumCryptoEngine()
    const storage = new MemoryVaultStorage()
    const vault = new VaultService({
      crypto,
      storage,
      clock,
      kdfParamsOverride: TEST_FAST_KDF_PARAMS,
      kdfPolicy: { allowTestFloor: true },
    })
    await vault.setupVault({ passphrase: 'synthetic-ui-prefs-passphrase' })
    const store = new UiPrefsVault(vault)
    const initial = await store.read()
    expect(initial.widgets.length).toBe(DEFAULT_WIDGETS.length)
    const updated = moveWidget(toggleWidget(initial, 'insights', false), 'goals', -1)
    await store.save(updated)

    // Verify encrypted record uses opaque ID and contains zero plaintext widget or account markers
    const envelopes = await storage.listRecords()
    const uiEnv = envelopes.find((e) => e.id === 'mrbuck-ui-prefs')
    expect(uiEnv).toBeDefined()
    const cipherText = new TextDecoder('utf-8', { fatal: false }).decode(uiEnv!.ciphertext)
    expect(cipherText).not.toContain('headroom')
    expect(cipherText).not.toContain('insights')

    vault.lock()
    await vault.unlockWithPassphrase('synthetic-ui-prefs-passphrase')
    const reloaded = await store.read()
    expect(reloaded.widgets).toEqual(updated.widgets)
    await vault.dispose()
  })

  it('replicates category colour edits and resets across paired devices via openReplica (UX-02 sync)', async () => {
    const clock = new FakeClock('2026-12-26T00:00:00.000Z')
    const vaultA = new VaultService({
      crypto: new LibsodiumCryptoEngine(),
      storage: new MemoryVaultStorage(),
      clock,
      kdfParamsOverride: TEST_FAST_KDF_PARAMS,
      kdfPolicy: { allowTestFloor: true },
    })
    const vaultB = new VaultService({
      crypto: new LibsodiumCryptoEngine(),
      storage: new MemoryVaultStorage(),
      clock,
      kdfParamsOverride: TEST_FAST_KDF_PARAMS,
      kdfPolicy: { allowTestFloor: true },
    })
    await vaultA.setupVault({ passphrase: 'synthetic-sync-a-pass' })
    await vaultB.setupVault({ passphrase: 'synthetic-sync-b-pass' })

    const repA = await openReplica(vaultA)
    const repB = await openReplica(vaultB)
    await repA.trust(repB.id, true)
    await repB.trust(repA.id, true)

    const bookA = new LedgerVault(vaultA)
    await bookA.commit(
      0,
      [
        { type: 'category', id: 'food', name: 'Food & Dining', colour: '#FFFFF0' },
        { type: 'category', id: 'transport', name: 'Transport', colour: '#FFFFF0' },
      ],
      true,
    )

    // Transfer encrypted sync file A -> B and approve
    const transfer1 = await repA.exportFile(repB.id)
    const review1 = await repB.importFile(repA.id, transfer1)
    await review1.apply(true, [], false)

    const bookB = new LedgerVault(vaultB)
    let ledgerB = await bookB.read()
    expect(ledgerB.category('food').colour).toBe('#FFFFF0')
    expect(ledgerB.category('transport').colour).toBe('#FFFFF0')

    // Reset food colour on A back to starter default #FFA6C9 and replicate to B
    const ledgerA = await bookA.read()
    await bookA.commit(
      ledgerA.revision,
      [{ type: 'category', id: 'food', name: 'Food & Dining', colour: defaultCategoryColour('food') }],
      true,
    )
    const transfer2 = await repA.exportFile(repB.id)
    const review2 = await repB.importFile(repA.id, transfer2)
    await review2.apply(true, [], false)

    ledgerB = await bookB.read()
    expect(ledgerB.category('food').colour).toBe('#FFA6C9')
    expect(ledgerB.category('transport').colour).toBe('#FFFFF0')

    await vaultA.dispose()
    await vaultB.dispose()
  })
})
