import { useId, useMemo, useState, type FormEvent } from 'react'
import type { Category } from '../../domain/categories.ts'
import {
  CATEGORY_PRESET_PALETTE,
  categoryPresentation,
  defaultCategoryColour,
  formatSgd,
} from '../../domain/presentation.ts'
import { useApp } from '../context/AppContext.tsx'
import { CategoryBadge } from '../components/CategoryBadge.tsx'
import { CategoryColourEditor } from '../components/CategoryColourEditor.tsx'
import { BudgetComparisonChart, type BudgetChartRow } from '../components/Charts.tsx'

type BudgetFilter = 'all' | 'over' | 'rollover' | 'spent'

export function BudgetReviewView() {
  const {
    ledger,
    activeMonth,
    activePlan,
    cashFlow,
    commitLedgerChanges,
    addStarterCategories,
    announce,
    reportError,
  } = useApp()

  const [filter, setFilter] = useState<BudgetFilter>('all')
  const [search, setSearch] = useState('')
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [newName, setNewName] = useState('')
  const [newParent, setNewParent] = useState('')
  const [newColour, setNewColour] = useState(CATEGORY_PRESET_PALETTE[0]!.hex)
  const [busy, setBusy] = useState(false)

  const filterId = useId()
  const searchId = useId()
  const nameId = useId()
  const parentId = useId()
  const colourId = useId()

  const categories = ledger ? ledger.categories() : []
  const topLevelCategories = categories.filter((c) => c.parent === null)

  const chartRows: BudgetChartRow[] = useMemo(() => {
    if (!ledger || !cashFlow) return []
    const spentMap = new Map(cashFlow.outflows.byCategory.map((s) => [s.categoryId, s.minor]))
    const planCatMap = new Map((activePlan?.categories ?? []).map((c) => [c.id, c]))

    return categories
      .map((cat) => {
        const planCat = planCatMap.get(cat.id)
        const planned = planCat?.planned ?? 0
        const incoming = planCat?.incoming ?? 0
        const spent = planCat?.spent ?? spentMap.get(cat.id) ?? 0
        const balance = planCat?.balance ?? planned + incoming - spent
        return {
          visual: categoryPresentation(cat),
          planned,
          incoming,
          spent,
          balance,
          roll: planCat?.roll ?? false,
        }
      })
      .filter((row) => {
        if (search.trim() && !row.visual.name.toLowerCase().includes(search.trim().toLowerCase())) return false
        if (filter === 'over') return row.balance < 0
        if (filter === 'rollover') return row.roll
        if (filter === 'spent') return row.spent > 0
        return true
      })
  }, [ledger, cashFlow, activePlan, categories, filter, search])

  if (!ledger || !cashFlow) return null

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault()
    const trimmed = newName.trim()
    if (!trimmed) return
    const id = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `cat-${crypto.randomUUID().slice(0, 8)}`
    setBusy(true)
    try {
      await commitLedgerChanges([
        {
          type: 'category',
          id: ledger!.categories().some((c) => c.id === id) ? `${id}-${crypto.randomUUID().slice(0, 4)}` : id,
          name: trimmed,
          parent: newParent || null,
          colour: newColour,
        },
      ])
      setNewName('')
      setNewParent('')
      announce(`Category "${trimmed}" added.`)
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Could not add category.')
    } finally {
      setBusy(false)
    }
  }

  async function handleQuickReset(cat: Category) {
    const starter = defaultCategoryColour(cat.id)
    setBusy(true)
    try {
      await commitLedgerChanges([
        {
          type: 'category',
          id: cat.id,
          name: cat.name,
          parent: cat.parent,
          colour: starter,
        },
      ])
      announce(`Reset ${cat.name} colour to ${starter}.`)
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Could not reset colour.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Budget review · {activeMonth}</h1>
          <p className="card-subtitle">
            Compare planned budgets against recorded spending and customise category colours shared across every chart.
          </p>
        </div>
        {categories.length === 0 && (
          <button type="button" className="btn btn-primary" onClick={() => void addStarterCategories()}>
            Add starter categories
          </button>
        )}
      </div>

      {/* Filters */}
      <section className="card" aria-label="Budget review filters">
        <search>
          <div className="filter-bar">
            <div className="field">
              <label htmlFor={filterId}>Show categories</label>
              <select
                id={filterId}
                value={filter}
                onChange={(e) => setFilter(e.target.value as BudgetFilter)}
              >
                <option value="all">All categories</option>
                <option value="over">Over budget only</option>
                <option value="rollover">Rollover enabled</option>
                <option value="spent">With spending this month</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor={searchId}>Search category</label>
              <input
                id={searchId}
                type="search"
                placeholder="Filter by category name…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </search>
      </section>

      {/* Budget vs actual chart */}
      <section className="card" aria-labelledby="budget-chart-heading">
        <div className="card-header">
          <div>
            <h2 id="budget-chart-heading">Category spending vs plan</h2>
            <p className="card-subtitle">
              {activePlan
                ? `Approved plan for ${activeMonth} · Total flexible spent ${formatSgd(activePlan.spent)}`
                : `Showing recorded ${activeMonth} spending (approve a plan under Goals & Close to set category envelopes).`}
            </p>
          </div>
        </div>
        {chartRows.length > 0 ? (
          <BudgetComparisonChart rows={chartRows} month={activeMonth} />
        ) : (
          <p className="field-hint">No categories match the current filter.</p>
        )}
      </section>

      {/* Editable category palette & catalog */}
      <section className="card" aria-labelledby="category-studio-heading" data-testid="category-colour-studio">
        <div className="card-header">
          <div>
            <h2 id="category-studio-heading">Category colours &amp; catalog</h2>
            <p className="card-subtitle">
              Change or reset any category colour. Edits persist in your encrypted ledger across reloads, backups, and paired devices.
            </p>
          </div>
        </div>

        {categories.length > 0 && (
          <div className="table-scroll" style={{ marginBottom: '1rem' }}>
            <table className="data-table">
              <caption>Manage category colours and hierarchy</caption>
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Hex &amp; contrast</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => {
                  const vis = categoryPresentation(cat)
                  return (
                    <tr key={cat.id} data-category-row={cat.id}>
                      <th scope="row">
                        <CategoryBadge visual={vis} />
                        {cat.parent && (
                          <span className="field-hint" style={{ marginLeft: '0.5rem' }}>
                            (sub of {cat.parent})
                          </span>
                        )}
                      </th>
                      <td className="tabular">
                        <code>{vis.colour}</code>{' '}
                        <span className="field-hint">
                          ({vis.accessibility.contrastOnSurface.toFixed(1)}:1
                          {vis.accessibility.needsOutline ? ' · dark outline' : ''})
                        </span>
                      </td>
                      <td>
                        <div className="cluster">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setEditingCategory(cat)}
                          >
                            Edit colour
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={busy || !vis.isCustomColour}
                            onClick={() => void handleQuickReset(cat)}
                          >
                            Reset colour
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <form className="stack" onSubmit={handleAddCategory}>
          <h3>Add new category</h3>
          <div className="grid-3">
            <div className="field">
              <label htmlFor={nameId}>Category name</label>
              <input
                id={nameId}
                type="text"
                placeholder="e.g. Dining, MRT, Groceries"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor={parentId}>Parent category (optional)</label>
              <select id={parentId} value={newParent} onChange={(e) => setNewParent(e.target.value)}>
                <option value="">Top-level category</option>
                {topLevelCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={colourId}>Starting colour</label>
              <input
                id={colourId}
                type="color"
                value={newColour}
                onChange={(e) => setNewColour(e.target.value.toUpperCase())}
              />
            </div>
          </div>
          <div className="cluster">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              Approve new category
            </button>
          </div>
        </form>
      </section>

      {editingCategory && (
        <CategoryColourEditor
          key={editingCategory.id}
          category={editingCategory}
          onClose={() => setEditingCategory(null)}
        />
      )}
    </div>
  )
}
