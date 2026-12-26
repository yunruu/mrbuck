import { useEffect, useId, useRef, useState } from 'react'
import { formatBiometricFallbackGuidance, type StagedBackupRestore } from '../../index.ts'
import { operationId } from '../../domain/replication.ts'
import { limit, type Replica, type Review } from '../../adapters/replication/replica.ts'
import { startReplication } from '../../adapters/replication/session.ts'
import { useApp } from '../context/AppContext.tsx'
import { ModalDialog } from '../components/ModalDialog.tsx'

function zeroStaged(staged: StagedBackupRestore | null) {
  staged?.suppliedRecoveryKeyBytes?.fill(0)
}

export function SettingsView() {
  const {
    vault,
    reminderConfig,
    reminderStatus,
    inactivityTimeoutMs,
    biometricCap,
    biometricEnrolled,
    aiModelFiles,
    setAiModelFiles,
    exportBackup,
    stageRestore,
    commitRestore,
    updateReminderConfig,
    snoozeBackupReminder,
    updateInactivityTimeout,
    enrollBiometric,
    openVaultReplica,
    refresh,
    announce,
    reportError,
  } = useApp()

  const [intervalDays, setIntervalDays] = useState(String(reminderConfig?.intervalDays ?? 30))
  const [timeoutMinutes, setTimeoutMinutes] = useState(String(Math.round((inactivityTimeoutMs ?? 300000) / 60000)))
  const [restoreBytes, setRestoreBytes] = useState<Uint8Array | null>(null)
  const [restoreMode, setRestoreMode] = useState<'passphrase' | 'recovery-key'>('passphrase')
  const [restoreSecret, setRestoreSecret] = useState('')
  const [restoreNewPass, setRestoreNewPass] = useState('')
  const [staged, setStaged] = useState<StagedBackupRestore | null>(null)
  const stagedRef = useRef<StagedBackupRestore | null>(null)
  stagedRef.current = staged

  // Device replication state
  const [replica, setReplica] = useState<Replica | null>(null)
  const sessionRef = useRef<ReturnType<typeof startReplication> | null>(null)
  const [peers, setPeers] = useState<ReturnType<Replica['peers']>>([])
  const [selectedPeer, setSelectedPeer] = useState('')
  const [syncStatus, setSyncStatus] = useState('Open device sync to pair or transfer encrypted updates locally.')
  const [compareCode, setCompareCode] = useState<string | null>(null)
  const decisionRef = useRef<((ok: boolean) => void) | null>(null)
  const [confirmRevokePeer, setConfirmRevokePeer] = useState<string | null>(null)
  const [incomingReview, setIncomingReview] = useState<{
    peer: string
    review: Review
    apply: (discard: string[], forwarded: boolean) => Promise<void>
  } | null>(null)
  const [conflictChoices, setConflictChoices] = useState<Record<number, string>>({})
  const [acceptForwarded, setAcceptForwarded] = useState(false)
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const qrExpiryRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [qrVisible, setQrVisible] = useState(false)
  const scanQrInputRef = useRef<HTMLInputElement | null>(null)
  const importSyncInputRef = useRef<HTMLInputElement | null>(null)

  const intervalId = useId()
  const timeoutId = useId()
  const aiFilesId = useId()

  function clearQrCanvas() {
    if (qrExpiryRef.current !== null) {
      clearTimeout(qrExpiryRef.current)
      qrExpiryRef.current = null
    }
    const canvas = qrCanvasRef.current
    if (canvas) {
      const ctx = canvas.getContext('2d')
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height)
      canvas.width = 0
      canvas.height = 0
    }
    setQrVisible(false)
  }

  function clearStaged() {
    zeroStaged(stagedRef.current)
    stagedRef.current = null
    setStaged(null)
  }

  useEffect(() => {
    if (reminderConfig) setIntervalDays(String(reminderConfig.intervalDays))
  }, [reminderConfig])

  useEffect(() => {
    if (inactivityTimeoutMs !== null) setTimeoutMinutes(String(Math.max(1, Math.round(inactivityTimeoutMs / 60000))))
  }, [inactivityTimeoutMs])

  useEffect(() => {
    const onPageHide = () => {
      clearStaged()
      clearQrCanvas()
      decisionRef.current?.(false)
      decisionRef.current = null
    }
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
      clearStaged()
      clearQrCanvas()
      decisionRef.current?.(false)
      decisionRef.current = null
      sessionRef.current?.stop()
      sessionRef.current = null
    }
  }, [])

  async function handleExportBackup() {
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

  async function handleStageRestore() {
    if (!restoreBytes || !restoreSecret.trim()) return
    clearStaged()
    try {
      const next = await stageRestore(
        restoreBytes,
        restoreMode === 'passphrase'
          ? { kind: 'passphrase', passphrase: restoreSecret }
          : { kind: 'recovery-key', recoveryKey: restoreSecret },
      )
      setStaged(next)
      announce('Backup decrypted and verified in staging. Review counts before replacing your vault.')
    } catch (err) {
      clearStaged()
      reportError(err instanceof Error ? err.message : 'Backup verification failed. Existing vault unchanged.')
    }
  }

  async function handleCommitRestore() {
    if (!staged) return
    if (staged.usedCredentialKind === 'recovery-key' && restoreNewPass.length < 8) {
      reportError('Enter a new passphrase (at least 8 characters) when restoring with a recovery key.')
      return
    }
    try {
      await commitRestore(
        staged,
        restoreNewPass.length >= 8 ? { newPassphrase: restoreNewPass } : undefined,
      )
      clearStaged()
      setRestoreBytes(null)
      setRestoreSecret('')
      setRestoreNewPass('')
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Could not complete restore.')
    }
  }

  async function handleOpenSync() {
    try {
      const r = await openVaultReplica()
      setReplica(r)
      setPeers(r.peers())
      const active = r.peers().find((p) => !p.revoked)
      if (active) setSelectedPeer(active.id)
      const s = startReplication(vault, r, {
        status(msg) {
          setSyncStatus(msg)
          setPeers(r.peers())
        },
        confirm(code) {
          setCompareCode(code)
          return new Promise<boolean>((resolve) => {
            decisionRef.current = resolve
          })
        },
        connected() {
          clearQrCanvas()
          setCompareCode(null)
          setPeers(r.peers())
        },
        review(peer, review, apply) {
          setIncomingReview({ peer, review, apply })
          setConflictChoices({})
          setAcceptForwarded(false)
        },
      })
      sessionRef.current = s
      setSyncStatus('Device sync active while unlocked and open. No financial data traverses any server or relay.')
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Could not start device replication.')
    }
  }

  async function handleShowQr() {
    if (!sessionRef.current) return
    try {
      clearQrCanvas()
      const raw = sessionRef.current.pair()
      const rows = (await import('qr')).default(raw, 'raw')
      const canvas = qrCanvasRef.current
      if (!canvas) return
      canvas.width = canvas.height = (rows.length + 8) * 5
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#0A1931'
      rows.forEach((row, y) => row.forEach((on, x) => { if (on) ctx.fillRect((x + 4) * 5, (y + 4) * 5, 5, 5) }))
      setQrVisible(true)
      qrExpiryRef.current = setTimeout(() => {
        clearQrCanvas()
        setSyncStatus('Pairing QR expired after 2 minutes. Generate a fresh code when ready.')
      }, 120_000)
      setSyncStatus('Pairing QR ready for 2 minutes. Scan on your second device and compare verification codes.')
    } catch (err) {
      clearQrCanvas()
      reportError(err instanceof Error ? err.message : 'Could not generate pairing QR.')
    }
  }

  async function handleScanQr(file: File) {
    if (!sessionRef.current) return
    if (file.size > 12_000_000 || !/^image\/(png|jpeg|webp)$/.test(file.type)) {
      reportError('Choose a PNG, JPEG, or WebP QR image under 12 MB.')
      return
    }
    let image: ImageBitmap | null = null
    try {
      image = await createImageBitmap(file)
      if (image.width * image.height > 24_000_000) throw new Error('Image dimensions too large.')
      const box = document.createElement('canvas')
      const scale = Math.min(1, 1600 / Math.max(image.width, image.height))
      box.width = image.width * scale
      box.height = image.height * scale
      const ctx = box.getContext('2d')!
      ctx.drawImage(image, 0, 0, box.width, box.height)
      const decoded = (await import('qr/decode.js')).default(ctx.getImageData(0, 0, box.width, box.height))
      sessionRef.current.pair(decoded)
      setSyncStatus('Pairing code read. Waiting for direct authentication and code confirmation.')
    } catch {
      reportError('Could not decode QR image.')
    } finally {
      image?.close()
    }
  }

  async function handleExportSyncFile() {
    if (!replica || !selectedPeer) return
    try {
      const bytes = await replica.exportFile(selectedPeer)
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'mrbuck-transfer.mrbuck'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      announce('Encrypted peer transfer file exported locally.')
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Could not export peer transfer file.')
    }
  }

  async function handleImportSyncFile(file: File) {
    if (!replica || !selectedPeer) return
    if (file.size > limit + 40) {
      reportError('Transfer file exceeds size limit.')
      return
    }
    try {
      const review = await replica.importFile(selectedPeer, new Uint8Array(await file.arrayBuffer()))
      setIncomingReview({
        peer: selectedPeer,
        review,
        apply: async (discard: string[], forwarded: boolean) => {
          await review.apply(true, discard, forwarded)
        },
      })
      setConflictChoices({})
      setAcceptForwarded(false)
    } catch {
      reportError('Invalid, tampered, or untrusted peer transfer file. No changes applied.')
    }
  }

  async function handleApplyIncoming() {
    if (!incomingReview) return
    const { review, apply } = incomingReview
    const discard = review.conflicts.flatMap((c, i) => {
      const chosen = conflictChoices[i]
      return c.choices.filter((k) => k !== chosen)
    })
    try {
      await apply(discard, acceptForwarded)
      setIncomingReview(null)
      await refresh()
      announce('Applied reviewed incoming device changes.')
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Select one option per conflict and confirm forwarded authors if present.')
    }
  }

  async function handleConfirmRevoke() {
    if (!replica || !confirmRevokePeer) return
    try {
      await replica.revoke(confirmRevokePeer)
      const nextPeers = replica.peers()
      setPeers(nextPeers)
      setSelectedPeer(nextPeers.find((p) => !p.revoked)?.id ?? '')
      setConfirmRevokePeer(null)
      announce('Device revoked. Existing copies on the disconnected device remain.')
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Could not revoke device.')
    }
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Backup, security &amp; device sync</h1>
          <p className="card-subtitle">
            Keep encrypted backups, manage local unlock security, pair devices directly, and optionally load verified local AI files.
          </p>
        </div>
      </div>

      {/* Encrypted Backup & Restore */}
      <section className="card stack" aria-labelledby="backup-heading">
        <div className="card-header">
          <div>
            <h2 id="backup-heading">Encrypted backups &amp; reminders</h2>
            <p className="card-subtitle">
              Status: {reminderStatus?.reason.replace(/_/g, ' ') ?? 'active'}
              {reminderConfig?.lastBackupAt ? ` · Last backup ${reminderConfig.lastBackupAt.slice(0, 10)}` : ' · No backup exported yet'}
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => void handleExportBackup()}>
            Export encrypted backup
          </button>
        </div>

        <div className="grid-2">
          <div className="field">
            <label htmlFor={intervalId}>Reminder interval (days)</label>
            <div className="cluster">
              <input
                id={intervalId}
                type="number"
                min="1"
                max="365"
                value={intervalDays}
                onChange={(e) => setIntervalDays(e.target.value)}
                style={{ maxWidth: '8rem' }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void updateReminderConfig({ intervalDays: Math.max(1, Number(intervalDays) || 30) })}
              >
                Save interval
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void snoozeBackupReminder(7)}>
                Snooze 7d
              </button>
            </div>
          </div>

          <div className="field">
            <label htmlFor={timeoutId}>Auto-lock inactivity (minutes)</label>
            <div className="cluster">
              <input
                id={timeoutId}
                type="number"
                min="1"
                max="1440"
                value={timeoutMinutes}
                onChange={(e) => setTimeoutMinutes(e.target.value)}
                style={{ maxWidth: '8rem' }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  void updateInactivityTimeout(Math.max(1, Number(timeoutMinutes) || 5) * 60 * 1000)
                }
              >
                Save timeout
              </button>
            </div>
          </div>
        </div>

        <hr className="divider" />

        <div className="stack">
          <h3>Stage &amp; restore an encrypted backup</h3>
          <div className="grid-3">
            <div className="field">
              <label htmlFor="settings-restore-file">Backup file (.mrbuck-backup)</label>
              <input
                id="settings-restore-file"
                type="file"
                accept=".mrbuck-backup,application/octet-stream"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  clearStaged()
                  setRestoreBytes(file ? new Uint8Array(await file.arrayBuffer()) : null)
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="settings-restore-mode">Credential</label>
              <select
                id="settings-restore-mode"
                value={restoreMode}
                onChange={(e) => {
                  clearStaged()
                  setRestoreMode(e.target.value as 'passphrase' | 'recovery-key')
                }}
              >
                <option value="passphrase">Passphrase</option>
                <option value="recovery-key">Recovery key</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="settings-restore-secret">
                {restoreMode === 'passphrase' ? 'Passphrase' : 'Recovery key'}
              </label>
              <input
                id="settings-restore-secret"
                type={restoreMode === 'passphrase' ? 'password' : 'text'}
                value={restoreSecret}
                onChange={(e) => {
                  clearStaged()
                  setRestoreSecret(e.target.value)
                }}
              />
            </div>
          </div>
          <div className="cluster">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!restoreBytes || !restoreSecret.trim()}
              onClick={() => void handleStageRestore()}
            >
              Verify backup in staging
            </button>
          </div>

          {staged && (
            <div className="banner banner-positive">
              <div className="stack" style={{ width: '100%' }}>
                <strong>
                  Staged {staged.preview.incomingTotalRecords} records (exported {staged.preview.exportedAt.slice(0, 10)}). Active old pairings: 0.
                </strong>
                {staged.usedCredentialKind === 'recovery-key' && (
                  <div className="field">
                    <label htmlFor="settings-new-pass">New device passphrase (8+ chars)</label>
                    <input
                      id="settings-new-pass"
                      type="password"
                      value={restoreNewPass}
                      onChange={(e) => setRestoreNewPass(e.target.value)}
                    />
                  </div>
                )}
                <div className="cluster">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleCommitRestore()}>
                    Confirm &amp; replace local vault
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={clearStaged}>
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Biometric PRF */}
      <section className="card stack" aria-labelledby="bio-heading">
        <div className="card-header">
          <div>
            <h2 id="bio-heading">Biometric unlock (optional WebAuthn PRF)</h2>
            <p className="card-subtitle">
              {biometricCap ? formatBiometricFallbackGuidance(biometricCap) : 'Checking platform support…'}
            </p>
          </div>
          {biometricCap?.available && biometricCap.prfSupported && !biometricEnrolled && (
            <button type="button" className="btn btn-secondary" onClick={() => void enrollBiometric()}>
              Enrol biometric unlock
            </button>
          )}
          {biometricEnrolled && <span className="badge badge-positive">✓ Enrolled</span>}
        </div>
      </section>

      {/* Direct Device Replication (Phase 7) */}
      <section className="card stack" aria-labelledby="sync-heading" data-testid="device-sync-section">
        <div className="card-header">
          <div>
            <h2 id="sync-heading">Direct device replication (no financial relays)</h2>
            <p className="card-subtitle">{syncStatus}</p>
          </div>
          {!replica && (
            <button type="button" className="btn btn-primary" onClick={() => void handleOpenSync()}>
              Start device sync
            </button>
          )}
        </div>

        {replica && (
          <div className="stack">
            <p className="field-hint">
              This device ID: <code>{replica.id.slice(0, 16)}…</code>
            </p>
            <div className="cluster">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleShowQr()}>
                Show 2-minute pairing QR
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => scanQrInputRef.current?.click()}
              >
                Scan QR image
              </button>
              <input
                ref={scanQrInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f) void handleScanQr(f)
                }}
              />
            </div>

            <canvas
              ref={qrCanvasRef}
              hidden={!qrVisible}
              aria-label="Device pairing QR code"
              style={{ maxWidth: '240px', borderRadius: '0.5rem', border: '1px solid var(--mb-border-strong)' }}
            />

            {compareCode && (
              <div className="banner banner-warning">
                <span>
                  Confirm this code matches on both devices: <strong>{compareCode}</strong>
                </span>
                <div className="cluster">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      decisionRef.current?.(true)
                      decisionRef.current = null
                      setCompareCode(null)
                    }}
                  >
                    Approve pairing
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => {
                      decisionRef.current?.(false)
                      decisionRef.current = null
                      setCompareCode(null)
                    }}
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}

            {peers.length > 0 && (
              <div className="stack">
                <div className="field">
                  <label htmlFor="paired-peer-select">Paired devices ({peers.length})</label>
                  <select
                    id="paired-peer-select"
                    value={selectedPeer}
                    onChange={(e) => setSelectedPeer(e.target.value)}
                  >
                    {!selectedPeer && <option value="">No active paired device</option>}
                    {peers.map((p) => (
                      <option key={p.id} value={p.id} disabled={p.revoked}>
                        {p.id.slice(0, 12)}… ·{' '}
                        {p.revoked ? 'Revoked' : p.last ? `Last sync ${new Date(p.last).toLocaleString()}` : 'Paired'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="cluster">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={!selectedPeer}
                    onClick={() => void handleExportSyncFile()}
                  >
                    Export encrypted transfer (.mrbuck)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={!selectedPeer}
                    onClick={() => importSyncInputRef.current?.click()}
                  >
                    Import encrypted transfer
                  </button>
                  <input
                    ref={importSyncInputRef}
                    type="file"
                    accept=".mrbuck,application/octet-stream"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (f) void handleImportSyncFile(f)
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={!selectedPeer}
                    onClick={() => setConfirmRevokePeer(selectedPeer)}
                  >
                    Revoke device
                  </button>
                </div>
              </div>
            )}

            {incomingReview && (
              <div className="banner banner-warning">
                <div className="stack" style={{ width: '100%' }}>
                  <strong>
                    Review {incomingReview.review.incoming.length} incoming change(s) from {incomingReview.peer.slice(0, 12)}…
                  </strong>
                  {incomingReview.review.conflicts.map((c, idx) => (
                    <div key={idx} className="field">
                      <label htmlFor={`conflict-${idx}`}>Conflict on {c.fact}</label>
                      <select
                        id={`conflict-${idx}`}
                        value={conflictChoices[idx] ?? ''}
                        onChange={(e) => setConflictChoices((prev) => ({ ...prev, [idx]: e.target.value }))}
                      >
                        <option value="">Choose version to keep…</option>
                        {c.choices.map((id) => {
                          const op = incomingReview.review.incoming.find((o) => operationId(o) === id)
                          return (
                            <option key={id} value={id}>
                              {op ? `Incoming (${id.slice(0, 8)})` : `Keep local (${c.fact})`}
                            </option>
                          )
                        })}
                      </select>
                    </div>
                  ))}
                  {incomingReview.review.forwarded.length > 0 && (
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={acceptForwarded}
                        onChange={(e) => setAcceptForwarded(e.target.checked)}
                      />
                      <span>Accept changes forwarded from another paired device</span>
                    </label>
                  )}
                  <div className="cluster">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleApplyIncoming()}>
                      Approve &amp; apply changes
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIncomingReview(null)}>
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Optional On-Device AI model files */}
      <section className="card stack" aria-labelledby="ai-files-heading">
        <h2 id="ai-files-heading">Optional on-device AI model files</h2>
        <p className="card-subtitle">
          Viewing records, dashboards, and plans works immediately without model files. Select your verified local Qwen3-0.6B q4f16 files (579 MB) only when you want on-device suggestions or explanations.
        </p>
        <div className="field">
          <label htmlFor={aiFilesId}>Select local pinned model files (5 JSON + 1 ONNX)</label>
          <input
            id={aiFilesId}
            type="file"
            multiple
            accept=".json,.onnx"
            onChange={(e) => setAiModelFiles(e.target.files ? Array.from(e.target.files) : [])}
          />
          <span className="field-hint">
            {aiModelFiles.length > 0
              ? `${aiModelFiles.length} local file(s) staged in memory (verified via SHA-256 on each request, cleared on lock).`
              : 'No local model files selected.'}
          </span>
        </div>
      </section>

      <ModalDialog
        open={confirmRevokePeer !== null}
        title="Revoke paired device?"
        onClose={() => setConfirmRevokePeer(null)}
      >
        <div className="stack">
          <p>
            Revoking <code>{confirmRevokePeer?.slice(0, 12)}…</code> prevents it from receiving any future updates. Copies already synced to that device remain outside this device&apos;s control.
          </p>
          <div className="dialog-footer">
            <button type="button" className="btn btn-secondary" autoFocus onClick={() => setConfirmRevokePeer(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void handleConfirmRevoke()}>
              Confirm revocation
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  )
}
