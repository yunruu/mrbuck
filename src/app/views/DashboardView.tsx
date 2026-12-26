import { useEffect, useRef, useState } from 'react'
import { describe, explanationRequest } from '../../domain/advice.ts'
import { formatSgd, type WidgetId } from '../../domain/presentation.ts'
import { useApp } from '../context/AppContext.tsx'
import { AccountCoveragePanel } from '../components/AccountCoveragePanel.tsx'
import { MrBuckMark } from '../components/MrBuckBrand.tsx'
import { QuickEntryDialog } from '../components/QuickEntryDialog.tsx'
import { WidgetCustomizerDialog } from '../components/WidgetCustomizerDialog.tsx'

export function DashboardView() {
  const {
    ledger,
    activeMonth,
    activePlan,
    planView,
    uiPrefs,
    coverage,
    cashFlow,
    reminderStatus,
    aiModelFiles,
    setActiveRoute,
    addStarterCategories,
    exportBackup,
    snoozeBackupReminder,
    announce,
    reportError,
  } = useApp()

  const [quickOpen, setQuickOpen] = useState(false)
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [aiNote, setAiNote] = useState<string | null>(null)
  const [aiRunning, setAiRunning] = useState(false)
  const aiAbortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort()
      aiAbortRef.current = null
    }
  }, [])

  if (!ledger || !coverage || !cashFlow) return null
  const activeLedger = ledger
  const activeCoverage = coverage
  const activeCashFlow = cashFlow

  const reviewQueueCount = activeLedger.reviewQueue().length
  const hasShortfall =
    activePlan !== null &&
    ((activePlan.headroom !== null && activePlan.headroom < 0) ||
      activePlan.shortfall > 0 ||
      activePlan.fundingGap > 0 ||
      activePlan.allocation.deficit > 0)

  const deterministicSummary = activePlan
    ? describe(activePlan, activePlan.shortfall > 0 ? 'gap' : activePlan.provisional ? 'review' : 'plan')
    : null

  async function runLocalExplanation() {
    if (!activePlan) return
    const req = explanationRequest(activePlan)
    if (!req) return
    if (aiModelFiles.length === 0) {
      setActiveRoute('settings')
      announce('Select your local Qwen3-0.6B q4f16 model files under Backup & Sync to run on-device explanations.')
      return
    }
    aiAbortRef.current?.abort()
    const controller = new AbortController()
    aiAbortRef.current = controller
    setAiRunning(true)
    setAiNote('Verifying local model files…')
    try {
      const { infer } = await import('../../adapters/intelligence/session.ts')
      const out = await infer(aiModelFiles, [[req]], controller.signal, (msg) => {
        if (!controller.signal.aborted) setAiNote(msg)
      })
      if (controller.signal.aborted) return
      const topic = out.results[0]?.answers[0]
      setAiNote(
        topic
          ? (describe(activePlan, topic) ?? 'No local explanation available.')
          : 'Model abstained; review deterministic summary above.',
      )
    } catch {
      if (!controller.signal.aborted) {
        setAiNote('Local AI explanation unavailable. Your deterministic plan figures remain unaffected.')
      }
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null
        setAiRunning(false)
      }
    }
  }

  function cancelLocalExplanation() {
    aiAbortRef.current?.abort()
    aiAbortRef.current = null
    setAiRunning(false)
    setAiNote('Cancelled local AI explanation.')
  }

  async function handleQuickBackupExport() {
    try {
      const { bytes, filename, totalRecords } = await exportBackup()
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' }))
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      announce(`Exported encrypted backup (${totalRecords} records).`)
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Backup export failed.')
    }
  }

  function renderWidget(id: WidgetId) {
    switch (id) {
      case 'headroom':
        return (
          <section
            key="headroom"
            className="card card-hero"
            aria-labelledby="headroom-heading"
            data-testid="headroom-widget"
          >
            <div className="card-header">
              <div className="stack" style={{ gap: '0.35rem' }}>
                <div className="cluster">
                  <h2 id="headroom-heading">
                    {activeCoverage.isProvisional ? 'Provisional plan headroom' : 'Plan headroom'}
                  </h2>
                  {activeCoverage.isProvisional ? (
                    <span className="badge badge-warning" data-testid="provisional-badge">
                      <span aria-hidden="true">⚠</span> Provisional
                    </span>
                  ) : (
                    <span className="badge badge-positive" data-testid="verified-badge">
                      <span aria-hidden="true">✓</span> Accounts reviewed
                    </span>
                  )}
                </div>
                <p className="card-subtitle" data-testid="headroom-disclaimer">
                  SGD planning estimate for {activeMonth} — not a confirmed cash balance.
                </p>
              </div>

              {/* Mascot only on positive verified milestone with no shortfall and no reassessment needed */}
              {!hasShortfall &&
                !activeCoverage.isProvisional &&
                !planView?.reassess &&
                activePlan &&
                activePlan.headroom !== null && (
                  <div className="cluster">
                    <MrBuckMark size={44} />
                  </div>
                )}
            </div>

            {activePlan ? (
              <>
                <div
                  className={`hero-amount tabular ${hasShortfall ? 'hero-amount-danger' : ''}`}
                  data-testid="headroom-amount"
                >
                  {activePlan.headroom !== null ? formatSgd(activePlan.headroom) : 'Baseline needed'}
                </div>

                {hasShortfall && (
                  <div
                    className="banner banner-danger"
                    role="alert"
                    style={{ marginTop: '0.875rem' }}
                    data-testid="shortfall-alert"
                  >
                    <span>
                      <span aria-hidden="true">▲ </span>
                      Plan shortfall detected. Commitments, goals, or spending exceed available baseline funding. Review your budget or goal priorities.
                    </span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveRoute('goals')}>
                      Adjust plan
                    </button>
                  </div>
                )}

                {activeCoverage.isProvisional && activeCoverage.provisionalReasons.length > 0 && (
                  <div className="banner banner-warning" style={{ marginTop: '0.875rem' }} data-testid="provisional-banner">
                    <span>
                      <span aria-hidden="true">⚠ </span>
                      <strong>Provisional figure:</strong> {activeCoverage.provisionalReasons.join(' · ')}.
                    </span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveRoute('statements')}>
                      Import statements
                    </button>
                  </div>
                )}

                <div className="metric-grid">
                  <div className="metric-box">
                    <div className="metric-label">Income baseline</div>
                    <div className="metric-value tabular">
                      {activePlan.baseline !== null ? formatSgd(activePlan.baseline) : 'Unknown'}
                    </div>
                  </div>
                  <div className="metric-box">
                    <div className="metric-label">Commitments</div>
                    <div className="metric-value tabular">{formatSgd(activePlan.commitments)}</div>
                  </div>
                  <div className="metric-box">
                    <div className="metric-label">Goal savings</div>
                    <div className="metric-value tabular">{formatSgd(activePlan.allocation.allocated)}</div>
                  </div>
                  <div className="metric-box">
                    <div className="metric-label">Flexible spent</div>
                    <div className="metric-value tabular">{formatSgd(activePlan.spent)}</div>
                  </div>
                  <div className="metric-box">
                    <div className="metric-label">Upcoming bills</div>
                    <div className="metric-value tabular">{formatSgd(activePlan.upcoming)}</div>
                  </div>
                </div>
              </>
            ) : (
              <div className="empty-state" style={{ paddingBlock: '1rem' }}>
                <MrBuckMark size={64} decorative />
                <p>
                  No approved budget plan for <strong>{activeMonth}</strong> yet. Recorded spending so far:{' '}
                  <strong className="tabular">{formatSgd(activeCashFlow.outflows.totalMinor)}</strong> · Recorded income:{' '}
                  <strong className="tabular">{formatSgd(activeCashFlow.inflows.totalMinor)}</strong>.
                </p>
                <div className="cluster">
                  <button type="button" className="btn btn-primary" onClick={() => setActiveRoute('goals')}>
                    Build {activeMonth} plan
                  </button>
                  {activeLedger.categories().length === 0 && (
                    <button type="button" className="btn btn-secondary" onClick={() => void addStarterCategories()}>
                      Add starter categories
                    </button>
                  )}
                </div>
              </div>
            )}

            {planView?.reassess && (
              <div className="banner banner-warning" style={{ marginTop: '0.875rem' }}>
                <span>Ledger records changed since this plan was approved. Reassess before closing the month.</span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveRoute('goals')}>
                  Reassess plan
                </button>
              </div>
            )}
          </section>
        )

      case 'coverage':
        return <AccountCoveragePanel key="coverage" />

      case 'quick-entry':
        return (
          <section key="quick-entry" className="card" aria-labelledby="quick-actions-heading" data-testid="quick-entry-widget">
            <div className="card-header">
              <div>
                <h2 id="quick-actions-heading">Quick capture &amp; detailed reviews</h2>
                <p className="card-subtitle">
                  Detailed budget categories and cash-flow ledgers live in dedicated views to keep your main dashboard calm.
                </p>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setQuickOpen(true)}>
                + Quick entry
              </button>
            </div>

            <div className="grid-3">
              <div className="metric-box stack" style={{ gap: '0.45rem' }}>
                <div className="metric-label">Budget Review</div>
                <div className="metric-value tabular">{activeLedger.categories().length} categories</div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveRoute('budget')}>
                  Open Budget Review
                </button>
              </div>
              <div className="metric-box stack" style={{ gap: '0.45rem' }}>
                <div className="metric-label">Inflows &amp; Outflows</div>
                <div className="metric-value tabular">
                  {formatSgd(activeCashFlow.inflows.totalMinor, { signed: true })} /{' '}
                  {formatSgd(-activeCashFlow.outflows.totalMinor, { signed: true })}
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveRoute('cashflow')}>
                  Open Cash Flow
                </button>
              </div>
              <div className="metric-box stack" style={{ gap: '0.45rem' }}>
                <div className="metric-label">Uncategorised queue</div>
                <div className="metric-value tabular">
                  {reviewQueueCount} {reviewQueueCount === 1 ? 'item' : 'items'}
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveRoute('statements')}>
                  Import Statements
                </button>
              </div>
            </div>
          </section>
        )

      case 'goals':
        return (
          <section key="goals" className="card" aria-labelledby="goals-widget-heading" data-testid="goals-widget">
            <div className="card-header">
              <div>
                <h2 id="goals-widget-heading">Savings goals</h2>
                <p className="card-subtitle">
                  {activePlan && activePlan.allocation.rows.length > 0
                    ? `${formatSgd(activePlan.allocation.allocated)}/month allocated across ${activePlan.allocation.rows.length} goal${activePlan.allocation.rows.length === 1 ? '' : 's'}.`
                    : 'Compare deadlines and monthly contributions without touching your approved plan.'}
                </p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveRoute('goals')}>
                Compare scenarios
              </button>
            </div>

            {activePlan && activePlan.allocation.rows.length > 0 ? (
              <ul className="coverage-list" role="list">
                {activePlan.allocation.rows.map((goal) => {
                  const pct = goal.target > 0 ? Math.min(100, Math.round((goal.saved / goal.target) * 100)) : 100
                  return (
                    <li key={goal.id} className="coverage-item">
                      <div className="coverage-item-top">
                        <div className="cluster">
                          <strong>{goal.id}</strong>
                          <span className="badge">Priority {goal.priority}</span>
                          {goal.shortfall > 0 ? (
                            <span className="badge badge-danger">
                              <span aria-hidden="true">▲</span> Shortfall {formatSgd(goal.shortfall)}
                            </span>
                          ) : (
                            <span className="badge badge-positive">
                              <span aria-hidden="true">✓</span> On track ({goal.projected ?? goal.due})
                            </span>
                          )}
                        </div>
                        <span className="tabular" style={{ fontWeight: 700 }}>
                          {formatSgd(goal.monthly)}/mo
                        </span>
                      </div>
                      <div
                        className="progress-track"
                        role="progressbar"
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${goal.id} progress`}
                      >
                        <div className="progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="field-hint tabular">
                        Saved {formatSgd(goal.saved)} of {formatSgd(goal.target)} · Due {goal.due}
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="field-hint">No savings goals configured for {activeMonth} yet.</p>
            )}
          </section>
        )

      case 'insights':
        return (
          <section key="insights" className="card" aria-labelledby="insights-heading" data-testid="insights-widget">
            <div className="card-header">
              <div>
                <h2 id="insights-heading">Contextual insights &amp; vault health</h2>
                <p className="card-subtitle">Deterministic explanations from your local plan, plus optional on-device AI.</p>
              </div>
              {activePlan && activePlan.headroom !== null && (
                <div className="cluster">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={aiRunning}
                    onClick={() => void runLocalExplanation()}
                  >
                    {aiRunning ? 'Running locally…' : 'Explain locally (AI)'}
                  </button>
                  {aiRunning && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={cancelLocalExplanation}>
                      Cancel AI
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="stack">
              {deterministicSummary ? (
                <p>{deterministicSummary}</p>
              ) : (
                <p className="field-hint">
                  Approve a monthly plan or import a statement to see tailored deterministic guidance here.
                </p>
              )}

              <div role="status" aria-live="polite">
                {aiNote && (
                  <div className="banner">
                    <span>{aiNote}</span>
                  </div>
                )}
              </div>

              {reminderStatus?.due && (
                <div className="banner banner-warning">
                  <span>
                    <span aria-hidden="true">⚠ </span>
                    {reminderStatus.reason === 'never_backed_up'
                      ? 'You have not exported an encrypted backup yet. Browser storage can be cleared.'
                      : `Encrypted backup overdue (${reminderStatus.daysSinceLastBackup ?? 0} days since last export).`}
                  </span>
                  <div className="cluster">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleQuickBackupExport()}>
                      Export backup
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void snoozeBackupReminder(7)}
                    >
                      Snooze 7d
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )
    }
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Spending overview · {activeMonth}</h1>
          <p className="card-subtitle">Decide what you can spend while meeting your goals.</p>
        </div>
        <div className="cluster">
          <button type="button" className="btn btn-secondary" onClick={() => setCustomizeOpen(true)}>
            Customise widgets
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setQuickOpen(true)}>
            + Quick entry
          </button>
        </div>
      </div>

      {uiPrefs.widgets.filter((w) => w.visible).map((w) => renderWidget(w.id))}

      <QuickEntryDialog open={quickOpen} onClose={() => setQuickOpen(false)} />
      <WidgetCustomizerDialog open={customizeOpen} onClose={() => setCustomizeOpen(false)} />
    </div>
  )
}
