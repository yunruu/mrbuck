import { useId, useState, type FormEvent } from 'react'
import {
  setAccountCoverageOverride,
  type AccountCoverageItem,
} from '../../domain/presentation.ts'
import { useApp } from '../context/AppContext.tsx'

function statusBadge(item: AccountCoverageItem): { label: string; tone: string; icon: string } {
  switch (item.state) {
    case 'complete':
      return { label: 'Statement covered', tone: 'badge-positive', icon: '✓' }
    case 'confirmed-records':
      return { label: 'Records confirmed', tone: 'badge-positive', icon: '✓' }
    case 'confirmed-no-activity':
      return { label: 'No activity confirmed', tone: 'badge-positive', icon: '✓' }
    case 'snoozed':
      return { label: 'Snoozed · incomplete', tone: 'badge-warning', icon: '◷' }
    case 'dismissed':
      return { label: 'Dismissed · incomplete', tone: 'badge-warning', icon: '○' }
    case 'has-unresolved':
      return { label: 'Needs review', tone: 'badge-danger', icon: '!' }
    case 'needs-import':
      return { label: 'Import needed', tone: 'badge-warning', icon: '⇩' }
    case 'needs-confirmation':
      return { label: 'Needs confirmation', tone: 'badge-warning', icon: '?' }
  }
}

export function AccountCoveragePanel() {
  const {
    coverage,
    activeMonth,
    saveUiPrefs,
    commitLedgerChanges,
    setActiveRoute,
    setPendingImportAccount,
    announce,
    reportError,
  } = useApp()

  const [adding, setAdding] = useState(false)
  const [accountName, setAccountName] = useState('')
  const [accountMode, setAccountMode] = useState<'manual' | 'statement' | 'hybrid'>('statement')
  const [busy, setBusy] = useState(false)
  const nameId = useId()
  const modeId = useId()

  if (!coverage) return null

  async function updateOverride(
    account: string,
    buildOverride: () => Parameters<typeof setAccountCoverageOverride>[3],
    message: string,
  ) {
    setBusy(true)
    try {
      const override = buildOverride()
      await saveUiPrefs((prev) => setAccountCoverageOverride(prev, activeMonth, account, override))
      announce(message)
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Could not update account coverage.')
    } finally {
      setBusy(false)
    }
  }

  async function handleAddAccount(e: FormEvent) {
    e.preventDefault()
    const trimmed = accountName.trim()
    if (!trimmed) return
    setBusy(true)
    try {
      await commitLedgerChanges([{ type: 'account', id: trimmed, mode: accountMode }])
      setAccountName('')
      setAdding(false)
      announce(`Account "${trimmed}" (${accountMode}) saved.`)
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Could not add account.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card" aria-labelledby="coverage-heading" data-testid="account-coverage-widget">
      <div className="card-header">
        <div>
          <h2 id="coverage-heading">Account freshness &amp; coverage</h2>
          <p className="card-subtitle">
            {coverage.accounts.length === 0
              ? 'Add your Singapore bank, card, or cash accounts to track completeness.'
              : `${coverage.completeCount} of ${coverage.accounts.length} accounts verified for ${activeMonth}.`}
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAdding((v) => !v)}>
          {adding ? 'Cancel' : '+ Add account'}
        </button>
      </div>

      {adding && (
        <form
          className="stack"
          onSubmit={handleAddAccount}
          style={{
            padding: '0.875rem',
            marginBottom: '0.875rem',
            background: 'var(--mb-canvas)',
            borderRadius: 'var(--mb-radius-md)',
            border: '1px solid var(--mb-border-subtle)',
          }}
        >
          <div className="grid-2">
            <div className="field">
              <label htmlFor={nameId}>Account name</label>
              <input
                id={nameId}
                type="text"
                placeholder="e.g. DBS Multiplier, OCBC 360, UOB One"
                required
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor={modeId}>Tracking mode</label>
              <select
                id={modeId}
                value={accountMode}
                onChange={(e) => setAccountMode(e.target.value as 'manual' | 'statement' | 'hybrid')}
              >
                <option value="statement">Statement import</option>
                <option value="hybrid">Hybrid (statements + manual)</option>
                <option value="manual">Manual entries</option>
              </select>
            </div>
          </div>
          <div className="cluster">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              Save account
            </button>
          </div>
        </form>
      )}

      {coverage.accounts.length === 0 ? (
        <p className="field-hint">
          No accounts yet. Add an account above or import a DBS/POSB, OCBC, or UOB statement to create one automatically.
        </p>
      ) : (
        <ul className="coverage-list" role="list">
          {coverage.accounts.map((item) => {
            const badge = statusBadge(item)

            return (
              <li
                key={item.account}
                className="coverage-item"
                data-coverage-account={item.account}
                data-coverage-state={item.state}
              >
                <div className="coverage-item-top">
                  <div className="cluster">
                    <strong>{item.account}</strong>
                    <span className="badge">{item.mode}</span>
                    <span className={`badge ${badge.tone}`}>
                      <span aria-hidden="true">{badge.icon}</span> {badge.label}
                    </span>
                  </div>
                  <span className="field-hint tabular">
                    {item.latestPosted ? `Latest: ${item.latestPosted}` : 'No postings in month'}
                  </span>
                </div>

                <p className="field-hint">{item.summary}</p>

                <div className="cluster">
                  {(item.mode === 'statement' || item.mode === 'hybrid') && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busy}
                      onClick={() => {
                        setPendingImportAccount(item.account)
                        setActiveRoute('statements')
                      }}
                    >
                      Import<span className="visually-hidden"> for {item.account}</span>
                    </button>
                  )}

                  {item.state === 'has-unresolved' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busy}
                      onClick={() => setActiveRoute('cashflow')}
                    >
                      Review items<span className="visually-hidden"> for {item.account}</span>
                    </button>
                  )}

                  {!item.complete && item.state !== 'has-unresolved' && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy}
                      onClick={() =>
                        void updateOverride(
                          item.account,
                          () => ({ status: 'confirmed', updatedAt: new Date().toISOString() }),
                          `Confirmed records for ${item.account} (${activeMonth}).`,
                        )
                      }
                    >
                      Confirm records<span className="visually-hidden"> for {item.account}</span>
                    </button>
                  )}

                  {item.canConfirmNoActivity && !item.complete && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy}
                      onClick={() =>
                        void updateOverride(
                          item.account,
                          () => ({ status: 'no-activity', updatedAt: new Date().toISOString() }),
                          `Confirmed no activity for ${item.account} (${activeMonth}).`,
                        )
                      }
                    >
                      No activity<span className="visually-hidden"> for {item.account}</span>
                    </button>
                  )}

                  {item.reminderVisible && (
                    <>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() =>
                          void updateOverride(
                            item.account,
                            () => ({
                              status: 'snoozed',
                              until: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
                              updatedAt: new Date().toISOString(),
                            }),
                            `Snoozed reminder for ${item.account} for 7 days. Figures stay provisional.`,
                          )
                        }
                      >
                        Snooze 7d<span className="visually-hidden"> for {item.account}</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() =>
                          void updateOverride(
                            item.account,
                            () => ({ status: 'dismissed', updatedAt: new Date().toISOString() }),
                            `Dismissed reminder for ${item.account} this month. Figures stay provisional.`,
                          )
                        }
                      >
                        Dismiss<span className="visually-hidden"> reminder for {item.account}</span>
                      </button>
                    </>
                  )}

                  {(item.state === 'confirmed-records' ||
                    item.state === 'confirmed-no-activity' ||
                    item.state === 'snoozed' ||
                    item.state === 'dismissed') && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={busy}
                      onClick={() =>
                        void updateOverride(
                          item.account,
                          () => null,
                          `Reset coverage status for ${item.account} (${activeMonth}).`,
                        )
                      }
                    >
                      Reopen check<span className="visually-hidden"> for {item.account}</span>
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
