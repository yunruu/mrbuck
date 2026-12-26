import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { formatBiometricFallbackGuidance, type RecoveryGuidance, type StagedBackupRestore } from '../../index.ts'
import { useApp } from '../context/AppContext.tsx'
import { MrBuckMark } from '../components/MrBuckBrand.tsx'

type GateTab = 'primary' | 'recovery' | 'restore'
const TABS: readonly GateTab[] = ['primary', 'recovery', 'restore']

function zeroStaged(staged: StagedBackupRestore | null) {
  staged?.suppliedRecoveryKeyBytes?.fill(0)
}

export function AuthGate() {
  const {
    initialized,
    biometricCap,
    biometricEnrolled,
    setupVault,
    unlockPassphrase,
    unlockRecovery,
    unlockBiometric,
    stageRestore,
    commitRestore,
    diagnoseRecovery,
    notice,
  } = useApp()

  const [tab, setTab] = useState<GateTab>('primary')
  const [passphrase, setPassphrase] = useState('')
  const [confirmPassphrase, setConfirmPassphrase] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [enableBiometric, setEnableBiometric] = useState(false)
  const [recoveryInput, setRecoveryInput] = useState('')
  const [restoreBytes, setRestoreBytes] = useState<Uint8Array | null>(null)
  const [restoreFileName, setRestoreFileName] = useState('')
  const [restoreMode, setRestoreMode] = useState<'passphrase' | 'recovery-key'>('passphrase')
  const [restoreSecret, setRestoreSecret] = useState('')
  const [restoreNewPass, setRestoreNewPass] = useState('')
  const [stagedRestore, setStagedRestore] = useState<StagedBackupRestore | null>(null)
  const [guidance, setGuidance] = useState<RecoveryGuidance | null>(null)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const stagedRef = useRef<StagedBackupRestore | null>(null)
  stagedRef.current = stagedRestore
  const tabRefs = useRef<Record<GateTab, HTMLButtonElement | null>>({
    primary: null,
    recovery: null,
    restore: null,
  })

  const passId = useId()
  const confirmId = useId()
  const recoveryId = useId()
  const restoreFileId = useId()
  const restoreSecretId = useId()
  const restoreNewPassId = useId()
  const tabBaseId = useId()

  function clearSecrets() {
    zeroStaged(stagedRef.current)
    stagedRef.current = null
    setStagedRestore(null)
    setPassphrase('')
    setConfirmPassphrase('')
    setRecoveryInput('')
    setRestoreBytes(null)
    setRestoreFileName('')
    setRestoreSecret('')
    setRestoreNewPass('')
    setGuidance(null)
    setFormError(null)
  }

  useEffect(() => {
    const onPageHide = () => clearSecrets()
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
      zeroStaged(stagedRef.current)
      stagedRef.current = null
    }
  }, [])

  function switchTab(next: GateTab) {
    if (next === tab) return
    clearSecrets()
    setTab(next)
  }

  function handleTabKeyDown(e: KeyboardEvent<HTMLButtonElement>, current: GateTab) {
    const index = TABS.indexOf(current)
    let nextIndex: number | null = null
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length
    else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length
    else if (e.key === 'Home') nextIndex = 0
    else if (e.key === 'End') nextIndex = TABS.length - 1
    if (nextIndex !== null) {
      e.preventDefault()
      const target = TABS[nextIndex]!
      switchTab(target)
      tabRefs.current[target]?.focus()
    }
  }

  async function handleSetup(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    if (passphrase.length < 8) {
      setFormError('Passphrase must be at least 8 characters long.')
      return
    }
    if (passphrase !== confirmPassphrase) {
      setFormError('Passphrases do not match.')
      return
    }
    setBusy(true)
    try {
      await setupVault({
        passphrase,
        enableBiometricIfSupported: enableBiometric,
      })
      clearSecrets()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create encrypted vault.')
    } finally {
      setBusy(false)
    }
  }

  async function handleUnlockPass(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    if (!passphrase) {
      setFormError('Enter your vault passphrase.')
      return
    }
    setBusy(true)
    try {
      await unlockPassphrase(passphrase)
      clearSecrets()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Incorrect passphrase.')
    } finally {
      setBusy(false)
    }
  }

  async function handleUnlockRecovery(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    setBusy(true)
    try {
      if (!initialized) {
        const diag = await diagnoseRecovery(recoveryInput, false)
        setGuidance(diag)
        return
      }
      await unlockRecovery(recoveryInput)
      clearSecrets()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not unlock with recovery key.')
    } finally {
      setBusy(false)
    }
  }

  async function handleStageRestore(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    zeroStaged(stagedRestore)
    setStagedRestore(null)
    if (!restoreBytes) {
      setFormError('Choose an encrypted .mrbuck-backup file first.')
      return
    }
    if (!restoreSecret.trim()) {
      setFormError(restoreMode === 'passphrase' ? 'Enter the backup passphrase.' : 'Enter your recovery key.')
      return
    }
    setBusy(true)
    try {
      const staged = await stageRestore(
        restoreBytes,
        restoreMode === 'passphrase'
          ? { kind: 'passphrase', passphrase: restoreSecret }
          : { kind: 'recovery-key', recoveryKey: restoreSecret },
      )
      setStagedRestore(staged)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Backup verification failed. Existing data was not changed.')
    } finally {
      setBusy(false)
    }
  }

  async function handleCommitRestore() {
    if (!stagedRestore) return
    setFormError(null)
    if (stagedRestore.usedCredentialKind === 'recovery-key' && restoreNewPass.length < 8) {
      setFormError('Set a new passphrase (at least 8 characters) when restoring with a recovery key.')
      return
    }
    setBusy(true)
    try {
      await commitRestore(
        stagedRestore,
        restoreNewPass.length >= 8 ? { newPassphrase: restoreNewPass } : undefined,
      )
      clearSecrets()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not commit restored vault.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page" id="main-content">
      <div className="auth-card">
        <div className="auth-hero">
          <MrBuckMark size={80} />
          <h1>{initialized ? 'Unlock MrBuck' : 'Start privately with MrBuck'}</h1>
          <p className="card-subtitle">
            {initialized
              ? 'Your financial records stay encrypted on this device. Unlock locally to continue.'
              : 'Private Singapore budgeting on your device. No financial data or statements ever leave your device.'}
          </p>
        </div>

        <div role="status" aria-live="polite" aria-atomic="true">
          {notice && (
            <div className="banner">
              <span>{notice}</span>
            </div>
          )}
        </div>

        {formError && (
          <div className="banner banner-danger" role="alert">
            <span>
              <span aria-hidden="true">⚠ </span>
              {formError}
            </span>
          </div>
        )}

        <div className="cluster" role="tablist" aria-label="Vault access options">
          {TABS.map((t) => {
            const selected = tab === t
            const labelText =
              t === 'primary'
                ? initialized
                  ? 'Passphrase'
                  : 'Create local vault'
                : t === 'recovery'
                  ? 'Recovery key'
                  : 'Restore backup'
            return (
              <button
                key={t}
                ref={(el) => {
                  tabRefs.current[t] = el
                }}
                id={`${tabBaseId}-tab-${t}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${tabBaseId}-panel-${t}`}
                tabIndex={selected ? 0 : -1}
                className={`btn btn-sm ${selected ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => switchTab(t)}
                onKeyDown={(e) => handleTabKeyDown(e, t)}
              >
                {labelText}
              </button>
            )
          })}
        </div>

        {tab === 'primary' && !initialized && (
          <div
            role="tabpanel"
            id={`${tabBaseId}-panel-primary`}
            aria-labelledby={`${tabBaseId}-tab-primary`}
          >
            <form className="stack" onSubmit={handleSetup}>
              <div className="banner">
                <div className="stack" style={{ gap: '0.35rem' }}>
                  <strong>Local-only privacy guarantee</strong>
                  <span className="field-hint">
                    Everything is encrypted with Argon2id + XChaCha20-Poly1305 in your browser. Browser storage can be cleared, so export encrypted backups regularly. A recovery key alone cannot restore missing data.
                  </span>
                </div>
              </div>

              <div className="field">
                <label htmlFor={passId}>Passphrase (8+ characters)</label>
                <span id={`${passId}-hint`} className="field-hint">
                  Used to encrypt your local vault on this device.
                </span>
                <div className="password-wrap">
                  <input
                    id={passId}
                    type={showPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    aria-describedby={`${passId}-hint`}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-pressed={showPass}
                    onClick={() => setShowPass((v) => !v)}
                  >
                    {showPass ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div className="field">
                <label htmlFor={confirmId}>Confirm passphrase</label>
                <input
                  id={confirmId}
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={confirmPassphrase}
                  onChange={(e) => setConfirmPassphrase(e.target.value)}
                />
              </div>

              {biometricCap && (
                <div className="stack" style={{ gap: '0.35rem' }}>
                  {biometricCap.available && biometricCap.prfSupported ? (
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={enableBiometric}
                        onChange={(e) => setEnableBiometric(e.target.checked)}
                      />
                      <span>Also enable biometric unlock (WebAuthn PRF)</span>
                    </label>
                  ) : (
                    <p className="field-hint">{formatBiometricFallbackGuidance(biometricCap)}</p>
                  )}
                </div>
              )}

              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Creating encrypted vault…' : 'Create encrypted vault'}
              </button>
            </form>
          </div>
        )}

        {tab === 'primary' && initialized && (
          <div
            role="tabpanel"
            id={`${tabBaseId}-panel-primary`}
            aria-labelledby={`${tabBaseId}-tab-primary`}
          >
            <form className="stack" onSubmit={handleUnlockPass}>
              <div className="field">
                <label htmlFor={passId}>Vault passphrase</label>
                <div className="password-wrap">
                  <input
                    id={passId}
                    type={showPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-pressed={showPass}
                    onClick={() => setShowPass((v) => !v)}
                  >
                    {showPass ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div className="cluster">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Unlocking…' : 'Unlock vault'}
                </button>
                {biometricEnrolled && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={async () => {
                      setFormError(null)
                      setBusy(true)
                      try {
                        await unlockBiometric()
                        clearSecrets()
                      } catch (err) {
                        setFormError(err instanceof Error ? err.message : 'Biometric unlock failed. Use your passphrase.')
                      } finally {
                        setBusy(false)
                      }
                    }}
                  >
                    Unlock with biometrics
                  </button>
                )}
              </div>
            </form>
          </div>
        )}

        {tab === 'recovery' && (
          <div
            role="tabpanel"
            id={`${tabBaseId}-panel-recovery`}
            aria-labelledby={`${tabBaseId}-tab-recovery`}
          >
            <form className="stack" onSubmit={handleUnlockRecovery}>
              <div className="field">
                <label htmlFor={recoveryId}>Recovery key</label>
                <span id={`${recoveryId}-hint`} className="field-hint">
                  {initialized
                    ? 'Unlocks the encrypted vault stored on this device.'
                    : 'No local vault found on this device. Check recovery options or switch to Restore backup.'}
                </span>
                <input
                  id={recoveryId}
                  type="text"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="XXXXX-XXXXX-XXXXX-..."
                  value={recoveryInput}
                  onChange={(e) => setRecoveryInput(e.target.value)}
                  aria-describedby={`${recoveryId}-hint`}
                />
              </div>

              <button type="submit" className="btn btn-primary" disabled={busy}>
                {initialized ? 'Unlock with recovery key' : 'Check recovery options'}
              </button>

              <div role="status" aria-live="polite">
                {guidance && (
                  <div className="banner banner-warning">
                    <div className="stack" style={{ gap: '0.35rem' }}>
                      <strong>{guidance.headline}</strong>
                      <span>{guidance.explanation}</span>
                    </div>
                  </div>
                )}
              </div>
            </form>
          </div>
        )}

        {tab === 'restore' && (
          <div
            role="tabpanel"
            id={`${tabBaseId}-panel-restore`}
            aria-labelledby={`${tabBaseId}-tab-restore`}
            className="stack"
          >
            <form className="stack" onSubmit={handleStageRestore}>
              <div className="field">
                <label htmlFor={restoreFileId}>Encrypted backup file (.mrbuck-backup)</label>
                <input
                  id={restoreFileId}
                  type="file"
                  accept=".mrbuck-backup,application/octet-stream"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    zeroStaged(stagedRestore)
                    setStagedRestore(null)
                    if (!file) {
                      setRestoreBytes(null)
                      setRestoreFileName('')
                      return
                    }
                    setRestoreFileName(file.name)
                    setRestoreBytes(new Uint8Array(await file.arrayBuffer()))
                  }}
                />
                {restoreFileName && <span className="field-hint">Selected: {restoreFileName}</span>}
              </div>

              <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
                <legend className="field-hint" style={{ fontWeight: 700, marginBottom: '0.25rem' }}>
                  Unlock credential for this backup
                </legend>
                <div className="cluster">
                  <label className="checkbox-row">
                    <input
                      type="radio"
                      name="restore-mode"
                      checked={restoreMode === 'passphrase'}
                      onChange={() => {
                        zeroStaged(stagedRestore)
                        setStagedRestore(null)
                        setRestoreMode('passphrase')
                      }}
                    />
                    <span>Passphrase</span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="radio"
                      name="restore-mode"
                      checked={restoreMode === 'recovery-key'}
                      onChange={() => {
                        zeroStaged(stagedRestore)
                        setStagedRestore(null)
                        setRestoreMode('recovery-key')
                      }}
                    />
                    <span>Recovery key</span>
                  </label>
                </div>
              </fieldset>

              <div className="field">
                <label htmlFor={restoreSecretId}>
                  {restoreMode === 'passphrase' ? 'Backup passphrase' : 'Backup recovery key'}
                </label>
                <input
                  id={restoreSecretId}
                  type={restoreMode === 'passphrase' ? 'password' : 'text'}
                  autoComplete="off"
                  value={restoreSecret}
                  onChange={(e) => {
                    zeroStaged(stagedRestore)
                    setStagedRestore(null)
                    setRestoreSecret(e.target.value)
                  }}
                />
              </div>

              <button type="submit" className="btn btn-secondary" disabled={busy || !restoreBytes}>
                Verify backup in staging
              </button>
            </form>

            {stagedRestore && (
              <div className="banner banner-positive">
                <div className="stack" style={{ gap: '0.5rem', width: '100%' }}>
                  <strong>Backup verified in staging</strong>
                  <span>
                    {stagedRestore.preview.incomingTotalRecords} records exported on{' '}
                    {stagedRestore.preview.exportedAt.slice(0, 10)}. Existing vault present:{' '}
                    {stagedRestore.preview.existingVaultPresent ? 'Yes (will replace)' : 'No'}. Old paired devices activated: 0.
                  </span>
                  {stagedRestore.usedCredentialKind === 'recovery-key' && (
                    <div className="field">
                      <label htmlFor={restoreNewPassId}>New passphrase for this device (8+ characters)</label>
                      <input
                        id={restoreNewPassId}
                        type="password"
                        autoComplete="new-password"
                        value={restoreNewPass}
                        onChange={(e) => setRestoreNewPass(e.target.value)}
                      />
                    </div>
                  )}
                  <div className="cluster">
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={handleCommitRestore}>
                      Confirm and restore vault
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        zeroStaged(stagedRestore)
                        setStagedRestore(null)
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  )
}
