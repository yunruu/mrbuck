import { useId, useState, type FormEvent } from 'react'
import { formatBiometricFallbackGuidance, type RecoveryGuidance, type StagedBackupRestore } from '../../index.ts'
import { useApp } from '../context/AppContext.tsx'
import { MrBuckMark } from '../components/MrBuckBrand.tsx'

type GateTab = 'primary' | 'recovery' | 'restore'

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
  const [createdRecoveryKey, setCreatedRecoveryKey] = useState<string | null>(null)
  const [savedKeyAck, setSavedKeyAck] = useState(false)
  const [restoreBytes, setRestoreBytes] = useState<Uint8Array | null>(null)
  const [restoreFileName, setRestoreFileName] = useState('')
  const [restoreMode, setRestoreMode] = useState<'passphrase' | 'recovery-key'>('passphrase')
  const [restoreSecret, setRestoreSecret] = useState('')
  const [restoreNewPass, setRestoreNewPass] = useState('')
  const [stagedRestore, setStagedRestore] = useState<StagedBackupRestore | null>(null)
  const [guidance, setGuidance] = useState<RecoveryGuidance | null>(null)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const passId = useId()
  const confirmId = useId()
  const recoveryId = useId()
  const restoreFileId = useId()
  const restoreSecretId = useId()
  const restoreNewPassId = useId()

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
      const result = await setupVault({
        passphrase,
        enableBiometricIfSupported: enableBiometric,
      })
      setPassphrase('')
      setConfirmPassphrase('')
      setCreatedRecoveryKey(result.recoveryKey)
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
      setPassphrase('')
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
      setRecoveryInput('')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not unlock with recovery key.')
    } finally {
      setBusy(false)
    }
  }

  async function handleStageRestore(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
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
    if (restoreMode === 'recovery-key' && restoreNewPass.length < 8) {
      setFormError('Set a new passphrase (at least 8 characters) when restoring with a recovery key.')
      return
    }
    setBusy(true)
    try {
      await commitRestore(
        stagedRestore,
        restoreNewPass.length >= 8 ? { newPassphrase: restoreNewPass } : undefined,
      )
      setStagedRestore(null)
      setRestoreBytes(null)
      setRestoreSecret('')
      setRestoreNewPass('')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not commit restored vault.')
    } finally {
      setBusy(false)
    }
  }

  // Note: When setupVault succeeds, AppContext unlocks immediately and App.tsx mounts AppShell.
  // If user is still on AuthGate while createdRecoveryKey is shown (handled inside App if needed), show backup key confirmation.
  if (createdRecoveryKey && !savedKeyAck) {
    return (
      <main className="auth-page" id="main-content">
        <div className="auth-card">
          <div className="auth-hero">
            <MrBuckMark size={72} />
            <h1>Save your recovery key</h1>
            <p className="card-subtitle">
              Store this key offline. A recovery key unlocks a surviving encrypted vault or backup file, but cannot recreate erased data.
            </p>
          </div>
          <div className="recovery-key-box" data-testid="recovery-key-display">
            {createdRecoveryKey}
          </div>
          <label className="checkbox-row">
            <input type="checkbox" checked={savedKeyAck} onChange={(e) => setSavedKeyAck(e.target.checked)} />
            <span>I have saved my recovery key in a safe place.</span>
          </label>
        </div>
      </main>
    )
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

        {notice && (
          <div className="banner" role="status">
            <span>{notice}</span>
          </div>
        )}

        {formError && (
          <div className="banner banner-danger" role="alert">
            <span>
              <span aria-hidden="true">⚠ </span>
              {formError}
            </span>
          </div>
        )}

        <div className="cluster" role="tablist" aria-label="Vault access options">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'primary'}
            className={`btn btn-sm ${tab === 'primary' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setTab('primary')
              setFormError(null)
            }}
          >
            {initialized ? 'Passphrase' : 'Create local vault'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'recovery'}
            className={`btn btn-sm ${tab === 'recovery' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setTab('recovery')
              setFormError(null)
            }}
          >
            Recovery key
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'restore'}
            className={`btn btn-sm ${tab === 'restore' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setTab('restore')
              setFormError(null)
            }}
          >
            Restore backup
          </button>
        </div>

        {tab === 'primary' && !initialized && (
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
        )}

        {tab === 'primary' && initialized && (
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
        )}

        {tab === 'recovery' && (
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

            {guidance && (
              <div className="banner banner-warning" role="status">
                <div className="stack" style={{ gap: '0.35rem' }}>
                  <strong>{guidance.headline}</strong>
                  <span>{guidance.explanation}</span>
                </div>
              </div>
            )}
          </form>
        )}

        {tab === 'restore' && (
          <div className="stack">
            <form className="stack" onSubmit={handleStageRestore}>
              <div className="field">
                <label htmlFor={restoreFileId}>Encrypted backup file (.mrbuck-backup)</label>
                <input
                  id={restoreFileId}
                  type="file"
                  accept=".mrbuck-backup,application/octet-stream"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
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
                      onChange={() => setRestoreMode('passphrase')}
                    />
                    <span>Passphrase</span>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="radio"
                      name="restore-mode"
                      checked={restoreMode === 'recovery-key'}
                      onChange={() => setRestoreMode('recovery-key')}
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
                  onChange={(e) => setRestoreSecret(e.target.value)}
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
                  {restoreMode === 'recovery-key' && (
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
                    <button type="button" className="btn btn-secondary" onClick={() => setStagedRestore(null)}>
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
