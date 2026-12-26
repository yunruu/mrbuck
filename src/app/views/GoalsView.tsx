import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { minor } from '../../domain/ingestion/layouts.ts'
import type { Plan, Profile } from '../../domain/planning/budget.ts'
import type { Goal } from '../../domain/planning/goals.ts'
import type { Review } from '../../domain/planning/history.ts'
import { formatSgd } from '../../domain/presentation.ts'
import type { openPlanning } from '../../adapters/storage/planning-vault.ts'
import { useApp } from '../context/AppContext.tsx'

type PlanningSession = Awaited<ReturnType<typeof openPlanning>>

interface IncomeDraft {
  id: string
  amount: string
  kind: 'fixed' | 'variable'
  status: 'estimated' | 'confirmed'
  entry?: string
}

interface CommitmentDraft {
  id: string
  amount: string
  status: 'estimated' | 'confirmed'
  entry?: string
}

interface BudgetDraft {
  id: string
  amount: string
  roll: boolean
}

interface GoalDraft {
  id: string
  target: string
  saved: string
  due: string
  priority: string
  reserve: string
}

function toDollars(minorUnits?: number): string {
  if (minorUnits === undefined) return ''
  return (minorUnits / 100).toFixed(2)
}

function parseNonNegativeMinor(raw: string): number {
  const parsed = minor(raw.trim())
  if (parsed < 0) throw new RangeError('Amount must be zero or positive')
  return parsed
}

function safeMinor(raw: string): number {
  if (!raw.trim()) return 0
  try {
    return Math.max(0, minor(raw.trim()))
  } catch {
    return 0
  }
}

function profileToDrafts(profile: Profile | undefined, month: string) {
  return {
    incomes: (profile?.incomes ?? []).map((i) => ({
      id: i.id,
      amount: toDollars(i.amount),
      kind: i.kind,
      status: i.status,
      ...(i.entry ? { entry: i.entry } : {}),
    })) as IncomeDraft[],
    commitments: (profile?.commitments ?? []).map((c) => ({
      id: c.id,
      amount: toDollars(c.amount),
      status: c.status,
      ...(c.entry ? { entry: c.entry } : {}),
    })) as CommitmentDraft[],
    budgets: (profile?.budgets ?? []).map((b) => ({
      id: b.id,
      amount: toDollars(b.amount),
      roll: b.roll,
    })) as BudgetDraft[],
    goals: (profile?.goals ?? []).map((g) => ({
      id: g.id,
      target: toDollars(g.target),
      saved: toDollars(g.saved),
      due: g.due || month,
      priority: String(g.priority),
      reserve: g.reserve !== undefined ? toDollars(g.reserve) : '',
    })) as GoalDraft[],
    override: profile?.override !== undefined ? toDollars(profile.override) : '',
    extra: profile?.extra ? toDollars(profile.extra) : '',
  }
}

export function GoalsView() {
  const {
    ledger,
    activeMonth,
    openPlanningSession,
    refresh,
    announce,
    reportError,
  } = useApp()

  const sessionRef = useRef<PlanningSession | null>(null)
  const loadSeqRef = useRef(0)
  const [info, setInfo] = useState<ReturnType<PlanningSession['view']> | null>(null)
  const [incomes, setIncomes] = useState<IncomeDraft[]>([])
  const [commitments, setCommitments] = useState<CommitmentDraft[]>([])
  const [budgets, setBudgets] = useState<BudgetDraft[]>([])
  const [goals, setGoals] = useState<GoalDraft[]>([])
  const [override, setOverride] = useState('')
  const [extra, setExtra] = useState('')
  const [previewPlan, setPreviewPlan] = useState<Plan | null>(null)
  const [previewChanged, setPreviewChanged] = useState(false)
  const [approvable, setApprovable] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [closeReviews, setCloseReviews] = useState<Record<string, '' | 'confirmed' | 'inactive'>>({})
  const [closePreview, setClosePreview] = useState<ReturnType<PlanningSession['close']> | null>(null)
  const [reopenReady, setReopenReady] = useState(false)
  const [busy, setBusy] = useState(false)

  const overrideId = useId()
  const extraId = useId()

  async function loadSession() {
    const seq = ++loadSeqRef.current
    sessionRef.current?.cancel()
    sessionRef.current = null
    setClosePreview(null)
    setReopenReady(false)
    try {
      const s = await openPlanningSession(activeMonth)
      if (seq !== loadSeqRef.current) {
        s.cancel()
        return
      }
      sessionRef.current = s
      const v = s.view()
      setInfo(v)
      const drafts = profileToDrafts(v.current?.profile, activeMonth)
      setIncomes(drafts.incomes)
      setCommitments(drafts.commitments)
      setBudgets(drafts.budgets)
      setGoals(drafts.goals)
      setOverride(drafts.override)
      setExtra(drafts.extra)
      const rev: Record<string, '' | 'confirmed' | 'inactive'> = {}
      for (const a of v.current?.plan.accounts ?? []) rev[a.account] = ''
      setCloseReviews(rev)
    } catch (err) {
      if (seq === loadSeqRef.current) {
        reportError(err instanceof Error ? err.message : 'Could not open planning session.')
      }
    }
  }

  useEffect(() => {
    void loadSession()
    return () => {
      loadSeqRef.current += 1
      sessionRef.current?.cancel()
      sessionRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMonth, ledger?.revision])

  const draftProfile = useMemo<Profile | null>(() => {
    try {
      const builtIncomes = incomes
        .filter((i) => i.id.trim() && i.amount.trim())
        .map((i) => ({
          id: i.id.trim(),
          amount: parseNonNegativeMinor(i.amount),
          kind: i.kind,
          status: i.status,
          ...(i.entry ? { entry: i.entry } : {}),
        }))
      const builtCommitments = commitments
        .filter((c) => c.id && c.amount.trim())
        .map((c) => ({
          id: c.id,
          amount: parseNonNegativeMinor(c.amount),
          status: c.status,
          ...(c.entry ? { entry: c.entry } : {}),
        }))
      const builtBudgets = budgets
        .filter((b) => b.id && b.amount.trim())
        .map((b) => ({
          id: b.id,
          amount: parseNonNegativeMinor(b.amount),
          roll: b.roll,
        }))
      const builtGoals: Goal[] = goals
        .filter((g) => g.id.trim() && g.target.trim() && g.due)
        .map((g) => {
          const reserveMinor = g.reserve.trim() ? parseNonNegativeMinor(g.reserve) : 0
          return {
            id: g.id.trim(),
            target: parseNonNegativeMinor(g.target),
            saved: g.saved.trim() ? parseNonNegativeMinor(g.saved) : 0,
            due: g.due,
            priority: Math.max(1, Number.parseInt(g.priority || '1', 10) || 1),
            ...(reserveMinor > 0 ? { reserve: reserveMinor } : {}),
          }
        })
      const existingHistory = info?.current?.profile.history
      const existingWindfalls = info?.current?.profile.windfalls
      return {
        incomes: builtIncomes,
        commitments: builtCommitments,
        budgets: builtBudgets,
        goals: builtGoals,
        // Preserve existing lower-quartile history and windfalls so approvals never silently erase them.
        ...(existingHistory?.length ? { history: existingHistory } : {}),
        ...(existingWindfalls?.length ? { windfalls: existingWindfalls } : {}),
        ...(override.trim() ? { override: parseNonNegativeMinor(override) } : {}),
        ...(extra.trim() ? { extra: parseNonNegativeMinor(extra) } : {}),
      }
    } catch {
      return null
    }
  }, [incomes, commitments, budgets, goals, override, extra, info])

  // Deterministic real-time preview with ZERO AI calls
  useEffect(() => {
    const s = sessionRef.current
    if (!s || !info || info.closed) return
    setClosePreview(null)
    if (!draftProfile) {
      setPreviewError('Check entered SGD amounts (must be zero or positive), names, and dates.')
      setApprovable(false)
      return
    }
    try {
      const proposal = s.propose(draftProfile)
      setPreviewPlan(proposal.plan)
      setPreviewChanged(proposal.changed)
      setApprovable(proposal.approvable)
      setPreviewError(null)
    } catch (err) {
      setPreviewPlan(null)
      setApprovable(false)
      setPreviewError(err instanceof Error ? err.message : 'Check profile inputs.')
    }
  }, [draftProfile, info])

  if (!ledger || !info) return null

  const categories = info.categories
  const approvedPlan = info.current?.plan ?? null

  function nextUnusedCategoryId(): string | null {
    const used = new Set([...commitments.map((c) => c.id), ...budgets.map((b) => b.id)])
    return categories.find((c) => !used.has(c.id))?.id ?? categories[0]?.id ?? null
  }

  async function handleApprovePlan() {
    if (!sessionRef.current || !approvable) return
    setBusy(true)
    try {
      await sessionRef.current.approve(true)
      await refresh()
      announce(`Approved budget and goal plan for ${activeMonth}.`)
      await loadSession()
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Plan approval failed. Reload and review.')
    } finally {
      setBusy(false)
    }
  }

  function handleDiscardScenario() {
    sessionRef.current?.discard()
    const drafts = profileToDrafts(info?.current?.profile, activeMonth)
    setIncomes(drafts.incomes)
    setCommitments(drafts.commitments)
    setBudgets(drafts.budgets)
    setGoals(drafts.goals)
    setOverride(drafts.override)
    setExtra(drafts.extra)
    if (info?.current?.plan) {
      setPreviewPlan(info.current.plan)
      setPreviewChanged(false)
      setApprovable(false)
    }
    announce('Scenario changes discarded. Restored approved plan values.')
  }

  function handlePreviewClose() {
    if (!sessionRef.current || !approvedPlan) return
    try {
      const reviews: Review[] = approvedPlan.accounts.map((a) => ({
        account: a.account,
        status: closeReviews[a.account] as Review['status'],
      }))
      const preview = sessionRef.current.close(reviews)
      setClosePreview(preview)
      setPreviewError(null)
    } catch (err) {
      setClosePreview(null)
      setPreviewError(
        err instanceof Error ? err.message : 'Confirm every account and resolve outstanding items before closing.',
      )
    }
  }

  async function handleApproveClose() {
    if (!sessionRef.current || !closePreview) return
    setBusy(true)
    try {
      await sessionRef.current.approve(true)
      await refresh()
      announce(`Closed ${activeMonth} and locked rollover carry forward.`)
      await loadSession()
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Month close failed.')
    } finally {
      setBusy(false)
    }
  }

  async function handleReopenMonth() {
    if (!sessionRef.current) return
    if (!reopenReady) {
      try {
        sessionRef.current.reopen()
        setReopenReady(true)
        setPreviewError(null)
      } catch (err) {
        setPreviewError(err instanceof Error ? err.message : 'Reopen the following month first.')
      }
      return
    }
    setBusy(true)
    try {
      await sessionRef.current.approve(true)
      await refresh()
      announce(`Reopened ${activeMonth}. Audit history preserved.`)
      await loadSession()
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Could not reopen month.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Goals simulator &amp; month close · {activeMonth}</h1>
          <p className="card-subtitle">
            Simulate goal priorities, deadlines, and monthly reservations deterministically with zero AI calls. Nothing saves until you approve.
          </p>
        </div>
        {!info.closed && (
          <div className="cluster">
            <button type="button" className="btn btn-secondary" onClick={handleDiscardScenario}>
              Discard scenario
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!approvable || busy}
              onClick={() => void handleApprovePlan()}
            >
              {busy ? 'Saving…' : 'Approve plan'}
            </button>
          </div>
        )}
      </div>

      {info.closed && (
        <div className="banner banner-positive">
          <span>
            <strong>{activeMonth} is closed.</strong> Rolled forward {formatSgd(info.closed.rolled)} · Gap{' '}
            {formatSgd(info.closed.gap)}.
          </span>
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void handleReopenMonth()}>
            {reopenReady ? 'Confirm reopen month' : 'Preview reopen'}
          </button>
        </div>
      )}

      {previewError && (
        <div className="banner banner-danger" role="alert">
          <span>
            <span aria-hidden="true">⚠ </span>
            {previewError}
          </span>
        </div>
      )}

      {/* Scenario comparison summary */}
      {previewPlan && !info.closed && (
        <section className="card card-hero" aria-labelledby="scenario-comparison-heading" data-testid="scenario-comparison">
          <div className="card-header">
            <div>
              <h2 id="scenario-comparison-heading">Scenario comparison · Approved vs Preview</h2>
              <p className="card-subtitle">
                {previewChanged
                  ? 'Unsaved scenario preview. Approve to persist or Discard to restore.'
                  : 'Matches your currently approved plan.'}
              </p>
            </div>
            <span className={`badge ${previewPlan.allocation.deficit > 0 ? 'badge-danger' : 'badge-positive'}`}>
              {previewPlan.allocation.deficit > 0
                ? `Infeasible by ${formatSgd(previewPlan.allocation.deficit)}`
                : `Headroom ${previewPlan.headroom !== null ? formatSgd(previewPlan.headroom) : 'Unknown'}`}
            </span>
          </div>

          <div className="table-scroll" tabIndex={0} role="region" aria-label={`Approved vs preview scenario for ${activeMonth}`}>
            <table className="data-table">
              <caption>Approved plan vs current scenario ({activeMonth})</caption>
              <thead>
                <tr>
                  <th scope="col">Figure (SGD)</th>
                  <th scope="col" className="num">Approved</th>
                  <th scope="col" className="num">Scenario preview</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Income baseline ({previewPlan.basis})</th>
                  <td className="num">
                    {approvedPlan?.baseline !== null && approvedPlan?.baseline !== undefined
                      ? formatSgd(approvedPlan.baseline)
                      : '—'}
                  </td>
                  <td className="num">{previewPlan.baseline !== null ? formatSgd(previewPlan.baseline) : 'Unknown'}</td>
                </tr>
                <tr>
                  <th scope="row">Commitments</th>
                  <td className="num">{approvedPlan ? formatSgd(approvedPlan.commitments) : '—'}</td>
                  <td className="num">{formatSgd(previewPlan.commitments)}</td>
                </tr>
                <tr>
                  <th scope="row">Goal contributions</th>
                  <td className="num">{approvedPlan ? formatSgd(approvedPlan.allocation.allocated) : '—'}</td>
                  <td className="num" data-testid="scenario-goal-allocated">
                    {formatSgd(previewPlan.allocation.allocated)}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Plan headroom (estimate)</th>
                  <td className="num">
                    {approvedPlan?.headroom !== null && approvedPlan?.headroom !== undefined
                      ? formatSgd(approvedPlan.headroom)
                      : '—'}
                  </td>
                  <td className="num" data-testid="scenario-headroom">
                    {previewPlan.headroom !== null ? formatSgd(previewPlan.headroom) : 'Unknown'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {previewPlan.allocation.deficit > 0 && (
            <div className="banner banner-danger" role="alert" style={{ marginTop: '0.75rem' }}>
              <span>
                Manual goal reservations exceed available monthly capacity by {formatSgd(previewPlan.allocation.deficit)}. Lower a reservation or adjust budgets before approving.
              </span>
            </div>
          )}

          {previewPlan.allocation.rows.length > 0 && (
            <ul className="coverage-list" role="list" style={{ marginTop: '0.875rem' }}>
              {previewPlan.allocation.rows.map((row) => {
                const prevRow = approvedPlan?.allocation.rows.find((r) => r.id === row.id)
                return (
                  <li key={row.id} className="coverage-item" data-scenario-goal={row.id}>
                    <div className="coverage-item-top">
                      <strong>
                        {row.id} (Priority {row.priority})
                      </strong>
                      <span className="tabular" style={{ fontWeight: 700 }}>
                        {prevRow ? `${formatSgd(prevRow.monthly)} → ` : ''}
                        {formatSgd(row.monthly)}/mo
                      </span>
                    </div>
                    <span className="field-hint tabular">
                      Need {formatSgd(row.need)}/mo · Projected {row.projected ?? 'unfunded'} · Deadline gap{' '}
                      {formatSgd(row.shortfall)}
                      {row.shortfall > 0 ? ` · +${formatSgd(row.extraNeeded)}/mo needed` : ''}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      {/* Goal editor + live slider simulator */}
      {!info.closed && (
        <section className="card stack" aria-labelledby="goals-editor-heading">
          <div className="card-header">
            <div>
              <h2 id="goals-editor-heading">Savings goals</h2>
              <p className="card-subtitle">Lower priority number funds first. Drag a reservation slider to simulate trade-offs live.</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setGoals((prev) => [
                  ...prev,
                  {
                    id: `Goal ${prev.length + 1}`,
                    target: '3000.00',
                    saved: '0.00',
                    due: activeMonth,
                    priority: String(prev.length + 1),
                    reserve: '',
                  },
                ])
              }
            >
              + Add goal
            </button>
          </div>

          {goals.map((g, idx) => {
            const remainingMinor = Math.max(0, safeMinor(g.target) - safeMinor(g.saved))
            const maxSliderDollars = Math.floor(remainingMinor / 100)
            const currentReserveDollars = Math.min(maxSliderDollars, Math.floor(safeMinor(g.reserve) / 100))
            return (
              <fieldset key={idx} className="coverage-item" data-goal-editor={idx} style={{ margin: 0 }}>
                <legend className="visually-hidden">Goal {g.id || idx + 1}</legend>
                <div className="grid-3">
                  <div className="field">
                    <label htmlFor={`g-name-${idx}`}>Goal name</label>
                    <input
                      id={`g-name-${idx}`}
                      value={g.id}
                      onChange={(e) =>
                        setGoals((arr) => arr.map((x, i) => (i === idx ? { ...x, id: e.target.value } : x)))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`g-target-${idx}`}>Target (SGD)</label>
                    <input
                      id={`g-target-${idx}`}
                      inputMode="decimal"
                      value={g.target}
                      onChange={(e) =>
                        setGoals((arr) => arr.map((x, i) => (i === idx ? { ...x, target: e.target.value } : x)))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`g-saved-${idx}`}>Already saved (SGD)</label>
                    <input
                      id={`g-saved-${idx}`}
                      inputMode="decimal"
                      value={g.saved}
                      onChange={(e) =>
                        setGoals((arr) => arr.map((x, i) => (i === idx ? { ...x, saved: e.target.value } : x)))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`g-due-${idx}`}>Deadline month</label>
                    <input
                      id={`g-due-${idx}`}
                      type="month"
                      value={g.due}
                      onChange={(e) =>
                        setGoals((arr) => arr.map((x, i) => (i === idx ? { ...x, due: e.target.value } : x)))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`g-prio-${idx}`}>Priority</label>
                    <input
                      id={`g-prio-${idx}`}
                      type="number"
                      min="1"
                      value={g.priority}
                      onChange={(e) =>
                        setGoals((arr) => arr.map((x, i) => (i === idx ? { ...x, priority: e.target.value } : x)))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`g-res-${idx}`}>Manual reserve / mo (SGD)</label>
                    <input
                      id={`g-res-${idx}`}
                      inputMode="decimal"
                      placeholder="Auto"
                      value={g.reserve}
                      onChange={(e) =>
                        setGoals((arr) => arr.map((x, i) => (i === idx ? { ...x, reserve: e.target.value } : x)))
                      }
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor={`g-slider-${idx}`}>Simulate monthly reservation for {g.id || 'goal'}</label>
                  <input
                    id={`g-slider-${idx}`}
                    type="range"
                    min="0"
                    max={String(maxSliderDollars)}
                    step="10"
                    value={String(currentReserveDollars)}
                    onChange={(e) =>
                      setGoals((arr) =>
                        arr.map((x, i) =>
                          i === idx ? { ...x, reserve: e.target.value === '0' ? '' : `${e.target.value}.00` } : x,
                        ),
                      )
                    }
                  />
                </div>
                <div className="cluster">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setGoals((arr) => arr.filter((_, i) => i !== idx))}
                  >
                    Remove goal<span className="visually-hidden"> {g.id || idx + 1}</span>
                  </button>
                </div>
              </fieldset>
            )
          })}
        </section>
      )}

      {/* Income, commitments & flexible budgets */}
      {!info.closed && (
        <div className="grid-2">
          <section className="card stack" aria-labelledby="income-editor-heading">
            <div className="card-header">
              <h2 id="income-editor-heading">Income sources</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setIncomes((arr) => [
                    ...arr,
                    { id: `Income ${arr.length + 1}`, amount: '4000.00', kind: 'fixed', status: 'estimated' },
                  ])
                }
              >
                + Add income
              </button>
            </div>
            {incomes.map((inc, idx) => (
              <fieldset key={idx} className="coverage-item" style={{ margin: 0 }}>
                <legend className="visually-hidden">Income source {inc.id || idx + 1}</legend>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor={`inc-name-${idx}`}>Name</label>
                    <input
                      id={`inc-name-${idx}`}
                      value={inc.id}
                      onChange={(e) =>
                        setIncomes((arr) => arr.map((x, i) => (i === idx ? { ...x, id: e.target.value } : x)))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`inc-amt-${idx}`}>Monthly SGD</label>
                    <input
                      id={`inc-amt-${idx}`}
                      inputMode="decimal"
                      value={inc.amount}
                      onChange={(e) =>
                        setIncomes((arr) => arr.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`inc-kind-${idx}`}>Type</label>
                    <select
                      id={`inc-kind-${idx}`}
                      value={inc.kind}
                      onChange={(e) =>
                        setIncomes((arr) =>
                          arr.map((x, i) => (i === idx ? { ...x, kind: e.target.value as 'fixed' | 'variable' } : x)),
                        )
                      }
                    >
                      <option value="fixed">Fixed</option>
                      <option value="variable">Variable</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor={`inc-stat-${idx}`}>Status</label>
                    <select
                      id={`inc-stat-${idx}`}
                      value={inc.status}
                      onChange={(e) =>
                        setIncomes((arr) =>
                          arr.map((x, i) =>
                            i === idx ? { ...x, status: e.target.value as 'estimated' | 'confirmed' } : x,
                          ),
                        )
                      }
                    >
                      <option value="estimated">Estimated</option>
                      <option value="confirmed">Confirmed</option>
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setIncomes((arr) => arr.filter((_, i) => i !== idx))}
                >
                  Remove<span className="visually-hidden"> income {inc.id || idx + 1}</span>
                </button>
              </fieldset>
            ))}
            <div className="grid-2">
              <div className="field">
                <label htmlFor={overrideId}>Optional baseline override</label>
                <input id={overrideId} inputMode="decimal" value={override} onChange={(e) => setOverride(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor={extraId}>Extra income to allocate</label>
                <input id={extraId} inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} />
              </div>
            </div>
          </section>

          <section className="card stack" aria-labelledby="envelopes-editor-heading">
            <div className="card-header">
              <h2 id="envelopes-editor-heading">Commitments &amp; flexible budgets</h2>
              <div className="cluster">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={categories.length === 0}
                  onClick={() => {
                    const nextId = nextUnusedCategoryId()
                    if (!nextId) return
                    setCommitments((arr) => [...arr, { id: nextId, amount: '800.00', status: 'estimated' }])
                  }}
                >
                  + Commitment
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={categories.length === 0}
                  onClick={() => {
                    const nextId = nextUnusedCategoryId()
                    if (!nextId) return
                    setBudgets((arr) => [...arr, { id: nextId, amount: '400.00', roll: true }])
                  }}
                >
                  + Budget
                </button>
              </div>
            </div>

            {categories.length === 0 && (
              <p className="field-hint">Add categories in Budget Review before setting commitments or category envelopes.</p>
            )}

            {commitments.map((c, idx) => (
              <fieldset key={`c-${idx}`} className="coverage-item" style={{ margin: 0 }}>
                <legend className="visually-hidden">Commitment {idx + 1}</legend>
                <div className="grid-2">
                  <div className="field" style={{ gridColumn: '1 / -1' }}>
                    <label htmlFor={`com-cat-${idx}`}>Commitment</label>
                    <select
                      id={`com-cat-${idx}`}
                      value={c.id}
                      onChange={(e) =>
                        setCommitments((arr) => arr.map((x, i) => (i === idx ? { ...x, id: e.target.value } : x)))
                      }
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor={`com-amt-${idx}`}>Monthly SGD</label>
                    <input
                      id={`com-amt-${idx}`}
                      inputMode="decimal"
                      value={c.amount}
                      onChange={(e) =>
                        setCommitments((arr) => arr.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`com-stat-${idx}`}>Status</label>
                    <select
                      id={`com-stat-${idx}`}
                      value={c.status}
                      onChange={(e) =>
                        setCommitments((arr) =>
                          arr.map((x, i) =>
                            i === idx ? { ...x, status: e.target.value as 'estimated' | 'confirmed' } : x,
                          ),
                        )
                      }
                    >
                      <option value="estimated">Estimated</option>
                      <option value="confirmed">Confirmed</option>
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setCommitments((arr) => arr.filter((_, i) => i !== idx))}
                >
                  Remove<span className="visually-hidden"> commitment {idx + 1}</span>
                </button>
              </fieldset>
            ))}

            {budgets.map((b, idx) => (
              <fieldset key={`b-${idx}`} className="coverage-item" style={{ margin: 0 }}>
                <legend className="visually-hidden">Flexible budget {idx + 1}</legend>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor={`bud-cat-${idx}`}>Flexible category</label>
                    <select
                      id={`bud-cat-${idx}`}
                      value={b.id}
                      onChange={(e) =>
                        setBudgets((arr) => arr.map((x, i) => (i === idx ? { ...x, id: e.target.value } : x)))
                      }
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor={`bud-amt-${idx}`}>Monthly budget SGD</label>
                    <input
                      id={`bud-amt-${idx}`}
                      inputMode="decimal"
                      value={b.amount}
                      onChange={(e) =>
                        setBudgets((arr) => arr.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)))
                      }
                    />
                  </div>
                </div>
                <div className="cluster" style={{ justifyContent: 'space-between' }}>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={b.roll}
                      onChange={(e) =>
                        setBudgets((arr) => arr.map((x, i) => (i === idx ? { ...x, roll: e.target.checked } : x)))
                      }
                    />
                    <span>Roll unused balance to next month</span>
                  </label>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setBudgets((arr) => arr.filter((_, i) => i !== idx))}
                  >
                    Remove<span className="visually-hidden"> budget {idx + 1}</span>
                  </button>
                </div>
              </fieldset>
            ))}
          </section>
        </div>
      )}

      {/* Month close */}
      {approvedPlan && !info.closed && !info.reassess && (
        <section className="card stack" aria-labelledby="close-heading">
          <h2 id="close-heading">Month-end close &amp; rollover</h2>
          <p className="card-subtitle">Confirm every account before previewing rollover balances and closing {activeMonth}.</p>
          <div className="grid-2">
            {approvedPlan.accounts.map((acc, idx) => (
              <div key={acc.account} className="field">
                <label htmlFor={`close-acc-${idx}`}>{acc.account}</label>
                <select
                  id={`close-acc-${idx}`}
                  value={closeReviews[acc.account] ?? ''}
                  onChange={(e) =>
                    setCloseReviews((prev) => ({
                      ...prev,
                      [acc.account]: e.target.value as '' | 'confirmed' | 'inactive',
                    }))
                  }
                >
                  <option value="">Select review outcome…</option>
                  <option value="confirmed">Records confirmed</option>
                  {!acc.activity && <option value="inactive">Confirmed no activity</option>}
                </select>
              </div>
            ))}
          </div>
          <div className="cluster">
            <button type="button" className="btn btn-secondary" onClick={handlePreviewClose}>
              Preview month close
            </button>
            {closePreview && (
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handleApproveClose()}>
                Approve close ({activeMonth})
              </button>
            )}
          </div>
          {closePreview && (
            <div className="banner">
              <span className="tabular">
                Rollover reserved: {formatSgd(closePreview.rolled)} · Available surplus: {formatSgd(closePreview.available)} · Overspent:{' '}
                {formatSgd(closePreview.overspent)} · Remaining gap: {formatSgd(closePreview.gap)}
              </span>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
