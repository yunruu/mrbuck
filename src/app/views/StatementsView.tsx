import { useEffect, useId, useRef, useState } from 'react'
import { categoryRequest, unresolved } from '../../domain/advice.ts'
import { detect, extract, type Mapping } from '../../domain/ingestion/layouts.ts'
import type { Choice, Statement, preview } from '../../domain/ingestion/review.ts'
import { formatMoney, formatSgd } from '../../domain/presentation.ts'
import { messages, readStatement } from '../../adapters/statements/read.ts'
import type { openReview } from '../../adapters/statements/session.ts'
import { useApp } from '../context/AppContext.tsx'

type ReviewSession = Awaited<ReturnType<typeof openReview>>
type PreviewResult = ReturnType<typeof preview>

export function StatementsView() {
  const {
    ledger,
    activeMonth,
    aiModelFiles,
    pendingImportAccount,
    setPendingImportAccount,
    openStatementReview,
    refresh,
    setActiveRoute,
    announce,
    reportError,
  } = useApp()

  const sessionRef = useRef<ReviewSession | null>(null)
  const [files, setFiles] = useState<Statement[]>([])
  const [choices, setChoices] = useState<Map<string, Choice>>(() => new Map())
  const [result, setResult] = useState<PreviewResult | null>(null)
  const [reviewMonth, setReviewMonth] = useState<string>(activeMonth)
  const [account, setAccount] = useState(pendingImportAccount ?? '')
  const [pdfPassword, setPdfPassword] = useState('')
  const [onlyUncertain, setOnlyUncertain] = useState(false)
  const [pendingRaw, setPendingRaw] = useState<{ account: string; digest: string; rows: string[][] } | null>(null)
  const [mapHeader, setMapHeader] = useState('1')
  const [mapDateCol, setMapDateCol] = useState('0')
  const [mapMerchantCol, setMapMerchantCol] = useState('1')
  const [mapAmountCol, setMapAmountCol] = useState('2')
  const [mapDirection, setMapDirection] = useState<'signed' | 'card'>('signed')
  const [mapOrder, setMapOrder] = useState<'DMY' | 'MDY'>('DMY')
  const [mapSgd, setMapSgd] = useState(true)
  const [status, setStatus] = useState('Select a local DBS/POSB, OCBC, or UOB CSV, XLSX, or text PDF statement.')
  const [busy, setBusy] = useState(false)
  const [aiStatus, setAiStatus] = useState<string | null>(null)
  const [aiSuggestions, setAiSuggestions] = useState<Record<string, string>>({})
  const aiAbortRef = useRef<AbortController | null>(null)

  const accId = useId()
  const fileId = useId()
  const passId = useId()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Pre-fill account when navigated from AccountCoveragePanel "Import" button.
  useEffect(() => {
    if (pendingImportAccount) {
      setAccount(pendingImportAccount)
      setPendingImportAccount(null)
    }
  }, [pendingImportAccount, setPendingImportAccount])

  // Re-evaluate or clear open statement preview whenever activeMonth changes so wrong month is never approved.
  useEffect(() => {
    if (activeMonth === reviewMonth) return
    aiAbortRef.current?.abort()
    setAiSuggestions({})
    setAiStatus(null)
    setReviewMonth(activeMonth)
    if (sessionRef.current && files.length > 0) {
      try {
        const next = sessionRef.current.review(activeMonth, files, choices)
        setResult(next)
        setStatus(
          next.ready
            ? `Re-previewed for ${activeMonth}: ${next.counts.added} added, ${next.counts.matched} matched, ${next.counts.skipped} skipped.`
            : next.problem || `Resolve flagged rows for ${activeMonth} before approving.`,
        )
      } catch {
        sessionRef.current.invalidate()
        setResult(null)
        setStatus(`Switched to ${activeMonth}. Reload or adjust files before approving.`)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMonth])

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort()
      sessionRef.current?.cancel()
      sessionRef.current = null
    }
  }, [])

  if (!ledger) return null

  const accounts = Array.from(ledger.accountModes().keys())
  const categories = ledger.categories()

  async function ensureSession(): Promise<ReviewSession> {
    if (sessionRef.current && !sessionRef.current.signal.aborted) return sessionRef.current
    const opened = await openStatementReview()
    sessionRef.current = opened
    return opened
  }

  function runPreview(session: ReviewSession, nextFiles: Statement[], nextChoices: Map<string, Choice>) {
    aiAbortRef.current?.abort()
    setAiSuggestions({})
    setReviewMonth(activeMonth)
    const next = session.review(activeMonth, nextFiles, nextChoices)
    setResult(next)
    setStatus(
      next.ready
        ? `Preview ready for ${activeMonth}: ${next.counts.added} added, ${next.counts.matched} matched, ${next.counts.skipped} skipped.`
        : next.problem || 'Resolve flagged rows or control total differences before approving.',
    )
  }

  async function handleFileLoad() {
    const file = fileInputRef.current?.files?.[0]
    const targetAccount = account.trim()
    if (!targetAccount || !file) {
      setStatus('Enter or select an account name and choose a statement file.')
      return
    }
    const secret = pdfPassword
    setPdfPassword('') // Clear password immediately from React state
    if (fileInputRef.current) fileInputRef.current.value = ''

    setBusy(true)
    setPendingRaw(null)
    setStatus('Decoding statement locally in an isolated worker…')
    try {
      const session = await ensureSession()
      const decoded = await readStatement(file, secret, session.signal)
      if (session.signal.aborted) return

      if (detect(decoded.rows)) {
        const nextFiles = [...files, { account: targetAccount, ...decoded }]
        setFiles(nextFiles)
        runPreview(session, nextFiles, choices)
      } else {
        setPendingRaw({ account: targetAccount, ...decoded })
        setStatus('Unfamiliar layout detected. Map columns below to preview.')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      setStatus(
        Object.values(messages).includes(msg)
          ? msg
          : 'Could not decode file. Check password, layout, or export as UTF-8 CSV.',
      )
    } finally {
      setBusy(false)
    }
  }

  function applyCustomMapping() {
    if (!pendingRaw || !sessionRef.current) return
    try {
      const mapping: Mapping = {
        header: Math.max(-1, Number(mapHeader) - 1),
        date: Number(mapDateCol),
        merchant: Number(mapMerchantCol),
        amount: Number(mapAmountCol),
        direction: mapDirection,
        order: mapOrder,
        ...(mapSgd ? { unit: 'SGD' as const } : {}),
      }
      extract(pendingRaw.rows, mapping)
      const nextFiles = [...files, { ...pendingRaw, mapping }]
      setFiles(nextFiles)
      setPendingRaw(null)
      runPreview(sessionRef.current, nextFiles, choices)
    } catch {
      setStatus('Mapping invalid. Ensure distinct date, merchant, and amount columns.')
    }
  }

  function updateRowChoice(rowId: string, updater: (current: Choice) => Choice) {
    if (!sessionRef.current) return
    const nextChoices = new Map(choices)
    const current = nextChoices.get(rowId) ?? {}
    nextChoices.set(rowId, updater(current))
    setChoices(nextChoices)
    try {
      runPreview(sessionRef.current, files, nextChoices)
    } catch {
      setStatus('Check row correction values before approving.')
    }
  }

  async function handleSuggestAi() {
    if (!result) return
    if (aiModelFiles.length === 0) {
      setAiStatus('Select local Qwen3-0.6B q4f16 model files in Backup & Sync to enable on-device category suggestions.')
      return
    }
    const pending = unresolved(result.rows).flatMap((index) => {
      const row = result.rows[index]!
      const req = categoryRequest(row.merchant, categories)
      return req ? [{ rowId: row.id, req }] : []
    })
    if (pending.length === 0) {
      setAiStatus('No unresolved rows require AI suggestions.')
      return
    }
    aiAbortRef.current?.abort()
    const controller = new AbortController()
    aiAbortRef.current = controller
    setAiStatus('Starting on-device verification…')
    try {
      const { infer } = await import('../../adapters/intelligence/session.ts')
      const out = await infer(
        aiModelFiles,
        [pending.slice(0, 20).map((p) => p.req)],
        controller.signal,
        (msg) => {
          if (!controller.signal.aborted) setAiStatus(msg)
        },
      )
      if (controller.signal.aborted) return
      const answers = out.results[0]?.answers ?? []
      const map: Record<string, string> = {}
      answers.forEach((catId, i) => {
        if (catId && pending[i]) map[pending[i]!.rowId] = catId
      })
      setAiSuggestions(map)
      setAiStatus(
        `Suggested ${Object.keys(map).length} of ${Math.min(20, pending.length)} unresolved rows locally. Review before approving.`,
      )
    } catch {
      if (!controller.signal.aborted) {
        setAiStatus('Local suggestions cancelled or unavailable. You can classify rows manually.')
      }
    }
  }

  async function handleApproveMonth() {
    if (!sessionRef.current || !result?.ready || reviewMonth !== activeMonth) return
    setBusy(true)
    try {
      await sessionRef.current.approve(true)
      sessionRef.current = null
      setFiles([])
      setChoices(new Map())
      setResult(null)
      await refresh()
      announce(`Approved statement batch for ${reviewMonth} and saved atomically.`)
      setActiveRoute('dashboard')
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Approval failed. No partial batch was saved.')
    } finally {
      setBusy(false)
    }
  }

  function handleCancel() {
    aiAbortRef.current?.abort()
    sessionRef.current?.cancel()
    sessionRef.current = null
    setFiles([])
    setChoices(new Map())
    setResult(null)
    setPendingRaw(null)
    setAiSuggestions({})
    setStatus('Draft discarded. Ledger and learned rules were left unchanged.')
  }

  const visibleRows = result
    ? result.rows.filter((row) => {
        if (!onlyUncertain) return true
        return row.issues.length > 0 || row.matches.length > 0 || row.classification.reason === 'review'
      })
    : []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Statement import &amp; review · {activeMonth}</h1>
          <p className="card-subtitle">
            Decode CSV, XLSX, text PDF, and password-protected PDF files locally. Passwords stay in memory only and are never saved.
          </p>
        </div>
      </div>

      <section className="card stack" aria-labelledby="upload-heading">
        <h2 id="upload-heading">Add local statement file</h2>
        <div className="grid-3">
          <div className="field">
            <label htmlFor={accId}>Account</label>
            <input
              id={accId}
              list="statement-accounts"
              placeholder="e.g. DBS Multiplier, OCBC Card, UOB One"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
            />
            <datalist id="statement-accounts">
              {accounts.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </div>
          <div className="field">
            <label htmlFor={fileId}>Local statement (.csv, .xlsx, .pdf)</label>
            <input id={fileId} ref={fileInputRef} type="file" accept=".csv,.xlsx,.pdf" />
          </div>
          <div className="field">
            <label htmlFor={passId}>PDF password (optional, never saved)</label>
            <input
              id={passId}
              type="password"
              autoComplete="off"
              value={pdfPassword}
              onChange={(e) => setPdfPassword(e.target.value)}
            />
          </div>
        </div>
        <div className="cluster">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handleFileLoad()}>
            {busy ? 'Reading locally…' : 'Read statement locally'}
          </button>
          {result && (
            <button type="button" className="btn btn-secondary" onClick={handleCancel}>
              Cancel import
            </button>
          )}
        </div>
        <p className="field-hint" role="status">
          {status}
        </p>
      </section>

      {pendingRaw && (
        <section className="card stack" aria-labelledby="mapper-heading">
          <h2 id="mapper-heading">Assisted column mapping</h2>
          <p className="field-hint">Choose which columns correspond to Date, Merchant, and Amount.</p>
          <div className="grid-3">
            <div className="field">
              <label htmlFor="map-header">Header row (1-based, 0 for none)</label>
              <input id="map-header" type="number" min="0" value={mapHeader} onChange={(e) => setMapHeader(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="map-date">Date column (0-based)</label>
              <input id="map-date" type="number" min="0" value={mapDateCol} onChange={(e) => setMapDateCol(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="map-merchant">Merchant column (0-based)</label>
              <input id="map-merchant" type="number" min="0" value={mapMerchantCol} onChange={(e) => setMapMerchantCol(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="map-amount">Amount column (0-based)</label>
              <input id="map-amount" type="number" min="0" value={mapAmountCol} onChange={(e) => setMapAmountCol(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="map-order">Date order</label>
              <select id="map-order" value={mapOrder} onChange={(e) => setMapOrder(e.target.value as 'DMY' | 'MDY')}>
                <option value="DMY">Day / Month / Year</option>
                <option value="MDY">Month / Day / Year</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="map-dir">Amount convention</label>
              <select id="map-dir" value={mapDirection} onChange={(e) => setMapDirection(e.target.value as 'signed' | 'card')}>
                <option value="signed">Signed (+ credit, − debit)</option>
                <option value="card">Card (+ charge, CR credit)</option>
              </select>
            </div>
          </div>
          <label className="checkbox-row">
            <input type="checkbox" checked={mapSgd} onChange={(e) => setMapSgd(e.target.checked)} />
            <span>Confirm amounts are in SGD</span>
          </label>
          <div className="cluster">
            <button type="button" className="btn btn-primary btn-sm" onClick={applyCustomMapping}>
              Confirm mapping
            </button>
          </div>
        </section>
      )}

      {result && (
        <section className="card stack" aria-labelledby="review-preview-heading">
          <div className="card-header">
            <div>
              <h2 id="review-preview-heading">
                Month review · {result.counts.added} added, {result.counts.matched} matched, {result.counts.skipped} skipped
              </h2>
              {result.reports.map((rep) => (
                <p key={rep.account + rep.version} className="card-subtitle tabular">
                  {rep.account} ({rep.version}) · {rep.from ?? '—'} to {rep.to ?? '—'} · Debit {formatSgd(rep.totals.debit)} · Credit{' '}
                  {formatSgd(rep.totals.credit)} · {rep.balanced ? 'Controls balanced' : 'Control mismatch — check rows'}
                </p>
              ))}
            </div>
            <div className="cluster">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={onlyUncertain}
                  onChange={(e) => setOnlyUncertain(e.target.checked)}
                />
                <span>Only uncertain rows</span>
              </label>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleSuggestAi()}>
                Suggest categories locally (AI)
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!result.ready || !result.changes.length || reviewMonth !== activeMonth || busy}
                onClick={() => void handleApproveMonth()}
              >
                Approve entire month
              </button>
            </div>
          </div>

          <div role="status" aria-live="polite">
            {aiStatus && (
              <div className="banner">
                <span>{aiStatus}</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    aiAbortRef.current?.abort()
                    setAiStatus('Cancelled local AI request.')
                  }}
                >
                  Cancel AI
                </button>
              </div>
            )}
          </div>

          <div className="table-scroll" tabIndex={0} role="region" aria-label={`Extracted statement rows for ${reviewMonth}`}>
            <table className="data-table">
              <caption>Extracted statement rows for {reviewMonth}</caption>
              <thead>
                <tr>
                  <th scope="col">Line</th>
                  <th scope="col">Date</th>
                  <th scope="col">Merchant / Source</th>
                  <th scope="col" className="num">Amount</th>
                  <th scope="col">Disposition</th>
                  <th scope="col">Category</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => {
                  const rep = row.settled ?? row.amount
                  const suggested = aiSuggestions[row.id]
                  const dispositionValue = row.choice.exclude
                    ? 'exclude'
                    : row.choice.keep
                      ? 'keep'
                      : row.choice.target
                        ? `match:${row.choice.target}`
                        : ''

                  return (
                    <tr key={row.id}>
                      <td className="tabular">{row.index + 1}</td>
                      <td className="tabular">{row.posted ?? '—'}</td>
                      <td>
                        <strong>{row.merchant || 'Unknown'}</strong>
                        <div className="field-hint">{row.text}</div>
                        {row.issues.length > 0 && (
                          <span className="badge badge-danger">{row.issues.join(', ')}</span>
                        )}
                      </td>
                      <td className="num">{rep ? formatMoney(rep, { signed: true }) : '—'}</td>
                      <td>
                        {row.repeat ? (
                          <span className="badge">Duplicate skipped</span>
                        ) : (
                          <select
                            aria-label={`Disposition for line ${row.index + 1}`}
                            value={dispositionValue}
                            onChange={(e) => {
                              const val = e.target.value
                              updateRowChoice(row.id, (cur) => {
                                const next: Choice = {
                                  ...cur,
                                  exclude: val === 'exclude',
                                  keep: val === 'keep',
                                }
                                if (val.startsWith('match:')) next.target = val.slice(6)
                                else delete next.target
                                return next
                              })
                            }}
                          >
                            <option value="">Normal</option>
                            <option value="keep">Keep as distinct</option>
                            <option value="exclude">Exclude row</option>
                            {row.matches.map((m) => (
                              <option key={m.target} value={`match:${m.target}`}>
                                {m.kind} ({m.confidence}) · {m.reason}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td>
                        {!row.repeat && (
                          <div className="stack" style={{ gap: '0.25rem' }}>
                            <select
                              aria-label={`Category for line ${row.index + 1}`}
                              value={row.choice.category ?? ''}
                              onChange={(e) => {
                                const catVal = e.target.value
                                updateRowChoice(row.id, (cur) => {
                                  const next: Choice = { ...cur, remember: true }
                                  if (catVal) next.category = catVal
                                  else delete next.category
                                  return next
                                })
                              }}
                            >
                              <option value="">
                                {row.classification.category
                                  ? `Auto (${row.classification.category})`
                                  : 'Needs review'}
                              </option>
                              {categories.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.name}
                                </option>
                              ))}
                            </select>
                            {suggested && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() =>
                                  updateRowChoice(row.id, (cur) => ({ ...cur, category: suggested, remember: true }))
                                }
                              >
                                Apply AI: {categories.find((c) => c.id === suggested)?.name ?? suggested}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
