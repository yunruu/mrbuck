import { useEffect, useId, useState, type FormEvent } from 'react'
import { minor } from '../../domain/ingestion/layouts.ts'
import type { Change } from '../../domain/ledger.ts'
import { money } from '../../domain/values.ts'
import { useApp } from '../context/AppContext.tsx'
import { ModalDialog } from './ModalDialog.tsx'

interface QuickEntryDialogProps {
  readonly open: boolean
  readonly onClose: () => void
}

export function QuickEntryDialog({ open, onClose }: QuickEntryDialogProps) {
  const { ledger, activeMonth, commitLedgerChanges, announce } = useApp()

  const accounts = ledger ? Array.from(ledger.accountModes().keys()) : []
  const categories = ledger ? ledger.categories() : []

  const [direction, setDirection] = useState<'outflow' | 'inflow'>('outflow')
  const [status, setStatus] = useState<'recorded' | 'predicted'>('recorded')
  const [account, setAccount] = useState(accounts[0] ?? '__new__')
  const [newAccountName, setNewAccountName] = useState('')
  const [posted, setPosted] = useState(`${activeMonth}-15`)
  const [amountStr, setAmountStr] = useState('')
  const [merchant, setMerchant] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [remember, setRemember] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const accountId = useId()
  const newAccId = useId()
  const dateId = useId()
  const amountId = useId()
  const merchantId = useId()
  const catId = useId()

  // Sync account list, active month, and clear stale errors whenever dialog opens.
  useEffect(() => {
    if (!open) return
    setError(null)
    setPosted(`${activeMonth}-15`)
    const list = ledger ? Array.from(ledger.accountModes().keys()) : []
    setAccount((prev) => (prev !== '__new__' && list.includes(prev) ? prev : (list[0] ?? '__new__')))
  }, [open, activeMonth, ledger])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const targetAccount = account === '__new__' ? newAccountName.trim() : account.trim()
    if (!targetAccount) {
      setError('Choose or enter an account name.')
      return
    }
    let parsedMinor: number
    try {
      parsedMinor = minor(amountStr.trim())
      if (parsedMinor <= 0) {
        setError('Enter a positive SGD amount greater than 0.00 (use Direction for inflow vs outflow).')
        return
      }
    } catch {
      setError('Enter a valid SGD amount such as 12.50.')
      return
    }
    const signedMinor = direction === 'outflow' ? -parsedMinor : parsedMinor
    const entryId = `manual-${crypto.randomUUID()}`
    const changes: Change[] = []

    if (!ledger?.accountModes().has(targetAccount)) {
      changes.push({ type: 'account', id: targetAccount, mode: 'manual' })
    }

    const cleanLabel = merchant.trim()
    const signals = cleanLabel
      ? direction === 'inflow'
        ? { payer: cleanLabel }
        : { merchant: cleanLabel }
      : {}

    changes.push({
      type: 'add',
      id: entryId,
      account: targetAccount,
      status,
      posted,
      amount: money(signedMinor, 'SGD', 2),
      signals,
    })

    if (categoryId && status === 'recorded') {
      changes.push({
        type: 'decide',
        id: entryId,
        category: categoryId,
        scope: remember && cleanLabel ? 'remember' : 'once',
      })
    }

    setBusy(true)
    try {
      await commitLedgerChanges(changes)
      setAmountStr('')
      setMerchant('')
      setCategoryId('')
      setRemember(false)
      setNewAccountName('')
      announce(
        `${status === 'predicted' ? 'Predicted' : 'Recorded'} ${direction} saved to ${targetAccount}.`,
      )
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save entry.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ModalDialog open={open} title="Quick entry" onClose={onClose}>
      <form className="stack" onSubmit={handleSubmit}>
        {error && (
          <div className="banner banner-danger" role="alert">
            <span>
              <span aria-hidden="true">⚠ </span>
              {error}
            </span>
          </div>
        )}

        <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
          <legend className="field-hint" style={{ fontWeight: 700, marginBottom: '0.25rem' }}>
            Direction
          </legend>
          <div className="cluster">
            <label className="checkbox-row">
              <input
                type="radio"
                name="qe-dir"
                checked={direction === 'outflow'}
                onChange={() => setDirection('outflow')}
              />
              <span>− Outflow (Spending)</span>
            </label>
            <label className="checkbox-row">
              <input
                type="radio"
                name="qe-dir"
                checked={direction === 'inflow'}
                onChange={() => setDirection('inflow')}
              />
              <span>+ Inflow (Income)</span>
            </label>
          </div>
        </fieldset>

        <div className="grid-2">
          <div className="field">
            <label htmlFor={amountId}>Amount (SGD)</label>
            <input
              id={amountId}
              type="text"
              inputMode="decimal"
              placeholder="12.50"
              required
              autoFocus
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor={dateId}>Posted date</label>
            <input id={dateId} type="date" required value={posted} onChange={(e) => setPosted(e.target.value)} />
          </div>
        </div>

        <div className="grid-2">
          <div className="field">
            <label htmlFor={accountId}>Account</label>
            <select id={accountId} value={account} onChange={(e) => setAccount(e.target.value)}>
              {accounts.map((acc) => (
                <option key={acc} value={acc}>
                  {acc}
                </option>
              ))}
              <option value="__new__">+ New manual account…</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor={merchantId}>{direction === 'inflow' ? 'Payer / source' : 'Merchant / note'}</label>
            <input
              id={merchantId}
              type="text"
              placeholder={direction === 'inflow' ? 'e.g. Salary, Freelance' : 'e.g. Kopi stall, SimplyGo'}
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
            />
          </div>
        </div>

        {account === '__new__' && (
          <div className="field">
            <label htmlFor={newAccId}>New manual account name</label>
            <input
              id={newAccId}
              type="text"
              required
              placeholder="e.g. Cash Wallet"
              value={newAccountName}
              onChange={(e) => setNewAccountName(e.target.value)}
            />
          </div>
        )}

        <div className="grid-2">
          <div className="field">
            <label htmlFor={catId}>Category</label>
            <select
              id={catId}
              value={categoryId}
              disabled={status === 'predicted'}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Leave for review / rules</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
            <legend className="field-hint" style={{ fontWeight: 700, marginBottom: '0.25rem' }}>
              Entry status
            </legend>
            <div className="cluster">
              <label className="checkbox-row">
                <input
                  type="radio"
                  name="qe-status"
                  checked={status === 'recorded'}
                  onChange={() => setStatus('recorded')}
                />
                <span>Recorded</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="radio"
                  name="qe-status"
                  checked={status === 'predicted'}
                  onChange={() => setStatus('predicted')}
                />
                <span>Predicted</span>
              </label>
            </div>
          </fieldset>
        </div>

        {categoryId && status === 'recorded' && merchant.trim() && (
          <label className="checkbox-row">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            <span>Remember this category for future &ldquo;{merchant.trim()}&rdquo; entries</span>
          </label>
        )}

        <div className="dialog-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Approve & save entry'}
          </button>
        </div>
      </form>
    </ModalDialog>
  )
}
