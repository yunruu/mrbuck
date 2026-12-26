import { useId, useMemo, useState } from 'react'
import type { Category } from '../../domain/categories.ts'
import type { Entry } from '../../domain/ledger.ts'
import {
  categoryPresentation,
  formatMoney,
  formatSgd,
  uncategorisedPresentation,
} from '../../domain/presentation.ts'
import { useApp } from '../context/AppContext.tsx'
import { CategoryBadge } from '../components/CategoryBadge.tsx'
import { CategoryColourEditor } from '../components/CategoryColourEditor.tsx'
import { CashFlowCategoryChart } from '../components/Charts.tsx'
import { ModalDialog } from '../components/ModalDialog.tsx'
import { QuickEntryDialog } from '../components/QuickEntryDialog.tsx'

type DirectionFilter = 'all' | 'inflow' | 'outflow'
type StatusFilter = 'all' | 'recorded' | 'predicted' | 'review' | 'linked'
type PendingAction =
  | { readonly kind: 'reverse'; readonly entry: Entry }
  | { readonly kind: 'unlink'; readonly entry: Entry }
  | null

export function CashFlowView() {
  const { ledger, activeMonth, cashFlow, commitLedgerChanges, announce, reportError } = useApp()

  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [accountFilter, setAccountFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [search, setSearch] = useState('')
  const [quickOpen, setQuickOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [draftClassify, setDraftClassify] = useState<Record<string, string>>({})
  const [pendingAction, setPendingAction] = useState<PendingAction>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const dirId = useId()
  const statId = useId()
  const accId = useId()
  const catId = useId()
  const searchId = useId()

  const categories = useMemo(() => (ledger ? ledger.categories() : []), [ledger])
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const accounts = useMemo(() => (ledger ? Array.from(ledger.accountModes().keys()) : []), [ledger])

  const filteredRows: readonly Entry[] = useMemo(() => {
    if (!ledger) return []
    const reviewSet = new Set(ledger.reviewQueue())
    return ledger
      .entries()
      .filter((row) => row.posted.startsWith(activeMonth + '-'))
      .filter((row) => {
        const rep = row.settled ?? row.amount
        if (directionFilter === 'inflow' && rep.minor <= 0) return false
        if (directionFilter === 'outflow' && rep.minor >= 0) return false
        if (statusFilter === 'recorded' && (row.status !== 'recorded' || row.linked !== null)) return false
        if (statusFilter === 'predicted' && row.status !== 'predicted') return false
        if (statusFilter === 'review' && !reviewSet.has(row.id)) return false
        if (statusFilter === 'linked' && row.linked === null) return false
        if (accountFilter && row.account !== accountFilter) return false
        if (categoryFilter) {
          const cls = ledger.classification(row.id).category
          const hasSplit = row.splits.some((s) => s.category === categoryFilter)
          if (cls !== categoryFilter && !hasSplit) return false
        }
        if (search.trim()) {
          const hay = [row.signals.merchant, row.signals.payer, row.account, row.posted]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
          if (!hay.includes(search.trim().toLowerCase())) return false
        }
        return true
      })
      .sort((a, b) => (a.posted < b.posted ? 1 : a.posted > b.posted ? -1 : a.id.localeCompare(b.id)))
  }, [ledger, activeMonth, directionFilter, statusFilter, accountFilter, categoryFilter, search])

  if (!ledger || !cashFlow) return null

  async function handleClassify(entry: Entry, categoryId: string, scope: 'once' | 'remember') {
    if (!categoryId) return
    setBusyId(entry.id)
    try {
      await commitLedgerChanges([{ type: 'decide', id: entry.id, category: categoryId, scope }])
      setDraftClassify((prev) => {
        const copy = { ...prev }
        delete copy[entry.id]
        return copy
      })
      announce(`Classified entry as ${categoryMap.get(categoryId)?.name ?? categoryId} (${scope}).`)
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Could not save classification.')
    } finally {
      setBusyId(null)
    }
  }

  async function confirmPendingAction() {
    if (!pendingAction) return
    const { kind, entry } = pendingAction
    setBusyId(entry.id)
    try {
      if (kind === 'reverse') {
        await commitLedgerChanges([
          {
            type: 'reverse',
            id: `rev-${crypto.randomUUID()}`,
            original: entry.id,
            posted: entry.posted,
          },
        ])
        announce('Reversal entry recorded cleanly.')
      } else if (kind === 'unlink' && entry.linked) {
        await commitLedgerChanges([{ type: 'unlink', left: entry.id, right: entry.linked }])
        announce('Unlinked transfer pair. Both entries now appear in actual totals.')
      }
      setPendingAction(null)
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Could not complete action.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Inflows &amp; outflows · {activeMonth}</h1>
          <p className="card-subtitle">
            Direction signs, category labels, and custom colours stay consistent across inflows, outflows, and budget review.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setQuickOpen(true)}>
          + Quick entry
        </button>
      </div>

      {/* Summary metrics */}
      <div className="grid-3">
        <div className="card">
          <div className="metric-label">+ Recorded inflows</div>
          <div className="metric-value tabular" style={{ color: 'var(--mb-positive-text)' }} data-testid="total-inflows">
            {formatSgd(cashFlow.inflows.totalMinor, { signed: true })}
          </div>
        </div>
        <div className="card">
          <div className="metric-label">− Recorded outflows</div>
          <div className="metric-value tabular" data-testid="total-outflows">
            {formatSgd(-cashFlow.outflows.totalMinor, { signed: true })}
          </div>
        </div>
        <div className="card">
          <div className="metric-label">Net recorded cash flow</div>
          <div className="metric-value tabular" data-testid="total-net">
            {formatSgd(cashFlow.netMinor, { signed: true })}
          </div>
          <p className="field-hint">
            Excludes {cashFlow.linkedTransferPairs} linked transfer pair{cashFlow.linkedTransferPairs === 1 ? '' : 's'} &amp;{' '}
            {cashFlow.predictedCount} predicted row{cashFlow.predictedCount === 1 ? '' : 's'}.
          </p>
        </div>
      </div>

      {/* Category breakdown charts (sharing exact editable colours) */}
      <div className="grid-2">
        <section className="card" aria-labelledby="outflows-chart-heading">
          <div className="card-header">
            <h2 id="outflows-chart-heading">− Outflows by category</h2>
          </div>
          <CashFlowCategoryChart
            direction="outflow"
            totalMinor={cashFlow.outflows.totalMinor}
            slices={cashFlow.outflows.byCategory}
            month={activeMonth}
          />
        </section>

        <section className="card" aria-labelledby="inflows-chart-heading">
          <div className="card-header">
            <h2 id="inflows-chart-heading">+ Inflows by category</h2>
          </div>
          <CashFlowCategoryChart
            direction="inflow"
            totalMinor={cashFlow.inflows.totalMinor}
            slices={cashFlow.inflows.byCategory}
            month={activeMonth}
          />
        </section>
      </div>

      {/* Quick category colour legend */}
      {categories.length > 0 && (
        <section className="card" aria-label="Edit category colours">
          <div className="cluster" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <strong>Category legend</strong>
            <span className="field-hint">Select any category to customise or reset its colour</span>
          </div>
          <div className="cluster">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className="legend-chip-btn"
                onClick={() => setEditingCategory(cat)}
                data-legend-category={cat.id}
              >
                <CategoryBadge visual={categoryPresentation(cat)} compact />
                <span className="visually-hidden"> — edit colour</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Dense transaction ledger table — NO mascot */}
      <section className="card" aria-labelledby="ledger-table-heading" data-testid="transaction-ledger-section">
        <div className="card-header">
          <div>
            <h2 id="ledger-table-heading">Reviewed ledger ({filteredRows.length} rows)</h2>
            <p className="card-subtitle">Filter by direction, status, account, or category.</p>
          </div>
        </div>

        <search style={{ marginBottom: '1rem' }}>
          <div className="filter-bar">
            <div className="field">
              <label htmlFor={dirId}>Direction</label>
              <select
                id={dirId}
                value={directionFilter}
                onChange={(e) => setDirectionFilter(e.target.value as DirectionFilter)}
              >
                <option value="all">All directions</option>
                <option value="outflow">− Outflows</option>
                <option value="inflow">+ Inflows</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor={statId}>Status</label>
              <select
                id={statId}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              >
                <option value="all">All statuses</option>
                <option value="recorded">Recorded actuals</option>
                <option value="review">Needs category review</option>
                <option value="predicted">Predicted recurring</option>
                <option value="linked">Linked transfers</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor={accId}>Account</label>
              <select id={accId} value={accountFilter} onChange={(e) => setAccountFilter(e.target.value)}>
                <option value="">All accounts</option>
                {accounts.map((acc) => (
                  <option key={acc} value={acc}>
                    {acc}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={catId}>Category</label>
              <select id={catId} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="">All categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={searchId}>Search</label>
              <input
                id={searchId}
                type="search"
                placeholder="Merchant, payer, account…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </search>

        <div className="table-scroll" tabIndex={0} role="region" aria-label={`Ledger entries table for ${activeMonth}`}>
          <table className="data-table">
            <caption>Ledger entries for {activeMonth}</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Merchant / Source</th>
                <th scope="col">Account</th>
                <th scope="col">Category</th>
                <th scope="col">Status</th>
                <th scope="col" className="num">Amount (SGD)</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="field-hint">
                    No ledger entries match the current filters for {activeMonth}.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const rep = row.settled ?? row.amount
                  const cls = ledger.classification(row.id)
                  const cat = cls.category ? categoryMap.get(cls.category) : undefined
                  const visual = cat ? categoryPresentation(cat) : uncategorisedPresentation()
                  const editable = !row.linked && !row.reversalOf && !row.reversedBy && row.status === 'recorded'
                  const selectedDraft = draftClassify[row.id] ?? ''
                  const hasEvidence = Boolean(row.signals.merchant || row.signals.payer)

                  return (
                    <tr key={row.id} data-ledger-entry={row.id}>
                      <td className="tabular">{row.posted}</td>
                      <td>
                        <strong>{row.signals.merchant ?? row.signals.payer ?? 'Manual entry'}</strong>
                        {row.splits.length > 0 && (
                          <div className="field-hint">Split across {row.splits.length} categories</div>
                        )}
                      </td>
                      <td>{row.account}</td>
                      <td>
                        {row.splits.length > 0 ? (
                          <div className="cluster">
                            {row.splits.map((s, idx) => {
                              const splitCat = categoryMap.get(s.category)
                              return (
                                <CategoryBadge
                                  key={`${s.category}-${idx}`}
                                  visual={splitCat ? categoryPresentation(splitCat) : uncategorisedPresentation()}
                                  compact
                                />
                              )
                            })}
                          </div>
                        ) : (
                          <CategoryBadge visual={visual} compact />
                        )}
                      </td>
                      <td>
                        {row.status === 'predicted' ? (
                          <span className="badge badge-warning">Predicted</span>
                        ) : row.linked ? (
                          <span className="badge">Linked transfer</span>
                        ) : row.reversalOf ? (
                          <span className="badge">Reversal</span>
                        ) : row.reversedBy ? (
                          <span className="badge">Reversed</span>
                        ) : cls.reason === 'review' ? (
                          <span className="badge badge-warning">Review</span>
                        ) : (
                          <span className="badge badge-positive">Recorded</span>
                        )}
                      </td>
                      <td className="num">{formatMoney(rep, { signed: true })}</td>
                      <td>
                        <div className="cluster">
                          {editable && cls.reason === 'review' && categories.length > 0 && (
                            <>
                              <select
                                aria-label={`Choose category for ${row.signals.merchant ?? row.signals.payer ?? row.posted}`}
                                value={selectedDraft}
                                disabled={busyId === row.id}
                                style={{ minWidth: '8rem', minBlockSize: '38px', padding: '0.2rem 0.5rem' }}
                                onChange={(e) =>
                                  setDraftClassify((prev) => ({ ...prev, [row.id]: e.target.value }))
                                }
                              >
                                <option value="">Choose category…</option>
                                {categories.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                              {selectedDraft && (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    disabled={busyId === row.id}
                                    onClick={() => void handleClassify(row, selectedDraft, 'once')}
                                  >
                                    Once
                                  </button>
                                  {hasEvidence && (
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      disabled={busyId === row.id}
                                      onClick={() => void handleClassify(row, selectedDraft, 'remember')}
                                    >
                                      Remember
                                    </button>
                                  )}
                                </>
                              )}
                            </>
                          )}
                          {editable && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={busyId === row.id}
                              onClick={() => setPendingAction({ kind: 'reverse', entry: row })}
                            >
                              Reverse<span className="visually-hidden"> {row.signals.merchant ?? row.posted}</span>
                            </button>
                          )}
                          {row.linked && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busyId === row.id}
                              onClick={() => setPendingAction({ kind: 'unlink', entry: row })}
                            >
                              Unlink<span className="visually-hidden"> {row.signals.merchant ?? row.posted}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <QuickEntryDialog open={quickOpen} onClose={() => setQuickOpen(false)} />
      <CategoryColourEditor category={editingCategory} onClose={() => setEditingCategory(null)} />

      <ModalDialog
        open={pendingAction !== null}
        title={pendingAction?.kind === 'unlink' ? 'Confirm unlink transfer' : 'Confirm entry reversal'}
        onClose={() => setPendingAction(null)}
      >
        {pendingAction && (
          <div className="stack">
            <p>
              {pendingAction.kind === 'unlink'
                ? 'Unlinking this transfer pair restores both entries to your recorded inflows and outflows. Proceed?'
                : `Record an offsetting reversal entry for ${pendingAction.entry.signals.merchant ?? pendingAction.entry.signals.payer ?? pendingAction.entry.posted} (${formatMoney(pendingAction.entry.settled ?? pendingAction.entry.amount, { signed: true })})?`}
            </p>
            <div className="dialog-footer">
              <button type="button" className="btn btn-secondary" autoFocus onClick={() => setPendingAction(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busyId !== null}
                onClick={() => void confirmPendingAction()}
              >
                {pendingAction.kind === 'unlink' ? 'Approve unlink' : 'Approve reversal'}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  )
}
