import { existsSync } from 'node:fs'
import { chromium, type Browser } from 'playwright-core'
import { createServer, type ViteDevServer } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { SYNTHETIC_FINANCIAL_CANARIES, generateSyntheticVaultDataset } from '../helpers/fixtures.ts'

const CHROME_PATH =
  process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const hasChrome = existsSync(CHROME_PATH)

describe.skipIf(!hasChrome)('Phase 2 real-Chrome browser E2E verification (SEC-01 & SEC-02)', () => {
  let viteServer: ViteDevServer
  let origin: string
  let browser: Browser

  beforeAll(async () => {
    viteServer = await createServer({
      configFile: 'vite.harness.config.ts',
      server: { host: 'localhost', port: 0 },
      logLevel: 'silent',
    })
    await viteServer.listen()
    const addr = viteServer.httpServer?.address()
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind local Vite harness server.')
    }
    origin = `http://localhost:${addr.port}`

    browser = await chromium.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: ['--no-first-run', '--disable-background-networking', '--disable-sync'],
    })
  })

  afterAll(async () => {
    await browser?.close()
    await viteServer?.close()
  })

  async function openMonitoredPage(context: Awaited<ReturnType<Browser['newContext']>>) {
    const page = await context.newPage()
    const networkViolations: string[] = []
    const consoleViolations: string[] = []
    const canaryRegex = new RegExp(
      SYNTHETIC_FINANCIAL_CANARIES.map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
      'i',
    )

    page.on('request', (req) => {
      const url = req.url()
      if (!url.startsWith(origin + '/') && !url.startsWith('data:') && !url.startsWith('blob:')) {
        networkViolations.push(`external-request:${url}`)
      }
      if (canaryRegex.test(url) || canaryRegex.test(req.postData() ?? '')) {
        networkViolations.push(`canary-in-request:${url}`)
      }
    })

    page.on('console', (msg) => {
      const text = msg.text()
      if (canaryRegex.test(text)) {
        consoleViolations.push(`canary-in-console:${text}`)
      }
    })

    await page.goto(origin + '/', { waitUntil: 'networkidle' })
    await page.waitForFunction(() => Boolean(window.__mrbuckHarness))
    return { page, networkViolations, consoleViolations }
  }

  it('verifies zero plaintext canaries after restart, inactivity auto-lock, WebAuthn PRF present & absent, and passphrase fallback', async () => {
    // --- Context 1: Biometric WebAuthn PRF PRESENT (via Chrome CDP virtual authenticator) ---
    const contextPrf = await browser.newContext()
    const { page, networkViolations, consoleViolations } = await openMonitoredPage(contextPrf)
    const cdp = await contextPrf.newCDPSession(page)
    await cdp.send('WebAuthn.enable')
    await cdp.send('WebAuthn.addVirtualAuthenticator', {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        hasPrf: true,
        automaticPresenceSimulation: true,
      },
    })

    // Setup vault with REAL production OWASP Argon2id calibration (no test override!)
    const setupRes = await page.evaluate(async () => {
      const h = window.__mrbuckHarness!
      const res = await h.vault.setupVault({
        passphrase: 'browser-e2e-passphrase-2026',
        inactivityTimeoutMs: 5_000,
        rpId: window.location.hostname,
        enableBiometricIfSupported: true,
      })
      await h.seedRecordsBatch([
        {
          collection: 'transaction',
          id: 'tx-chrome-1',
          payload: {
            merchant: 'Kopi stall',
            account: 'DBS Multiplier 8821',
            amountMinor: -450,
            currency: 'SGD',
            note: 'SGD-CANARY-9918',
          },
        },
        {
          collection: 'rule',
          id: 'rule-chrome-1',
          payload: { pattern: 'Salary ACME Pte Ltd', categoryId: 'income' },
        },
        {
          collection: 'preference',
          id: 'pref-chrome-1',
          payload: { label: 'Emergency Reserve 425000', colour: '#FFD65A' },
        },
        {
          collection: 'balance',
          id: 'bal-chrome-1',
          payload: { account: 'OCBC Frank 4410', amountMinor: 425_000, currency: 'SGD' },
        },
      ])
      return res
    })

    expect(setupRes.biometricEnrolled, setupRes.biometricReason).toBe(true)
    expect(setupRes.kdfParams.memLimitBytes).toBeGreaterThanOrEqual(19 * 1024 * 1024)

    // Test real inactivity timeout (5s) in browser
    await page.waitForTimeout(5_500)
    const lockedAfterTimeout = await page.evaluate(() => ({
      unlocked: window.__mrbuckHarness!.vault.isUnlocked(),
      cacheSize: window.__mrbuckHarness!.vault.getDecryptedProjectionCacheSize(),
    }))
    expect(lockedAfterTimeout.unlocked).toBe(false)
    expect(lockedAfterTimeout.cacheSize).toBe(0)

    // Reload page (simulated browser restart)
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForFunction(() => Boolean(window.__mrbuckHarness))

    // Sweep locked IndexedDB, localStorage, sessionStorage, Cache Storage, and URL after restart
    const dump = await page.evaluate(() => window.__mrbuckHarness!.dumpAllStorageText())
    const combinedDump = [
      dump.indexedDb,
      dump.localStorage,
      dump.sessionStorage,
      dump.cacheStorage,
      dump.href,
    ].join('\n')
    for (const canary of SYNTHETIC_FINANCIAL_CANARIES) {
      expect(combinedDump, `Found plaintext canary "${canary}" in locked Chrome storage/cache/URL`).not.toContain(
        canary,
      )
    }

    // Unlock after restart using real Chrome CDP WebAuthn PRF (without passphrase!)
    const prfUnlockRes = await page.evaluate(async () => {
      const h = window.__mrbuckHarness!
      await h.vault.unlockWithBiometric()
      const rec = await h.vault.getRecord<{ merchant: string; amountMinor: number }>(
        'transaction',
        'tx-chrome-1',
      )
      return { unlocked: h.vault.isUnlocked(), merchant: rec?.payload.merchant, amountMinor: rec?.payload.amountMinor }
    })
    expect(prfUnlockRes).toEqual({ unlocked: true, merchant: 'Kopi stall', amountMinor: -450 })

    // Verify passphrase fallback ALSO works on the same vault
    const passFallbackRes = await page.evaluate(async () => {
      const h = window.__mrbuckHarness!
      h.vault.lock()
      await h.vault.unlockWithPassphrase('browser-e2e-passphrase-2026')
      return h.vault.isUnlocked()
    })
    expect(passFallbackRes).toBe(true)

    expect(networkViolations).toEqual([])
    expect(consoleViolations).toEqual([])
    await contextPrf.close()

    // --- Context 2: Biometric WebAuthn PRF ABSENT (hasPrf: false) -> clean passphrase fallback ---
    const contextNoPrf = await browser.newContext()
    const { page: pageNoPrf } = await openMonitoredPage(contextNoPrf)
    const cdpNoPrf = await contextNoPrf.newCDPSession(pageNoPrf)
    await cdpNoPrf.send('WebAuthn.enable')
    await cdpNoPrf.send('WebAuthn.addVirtualAuthenticator', {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        hasPrf: false,
        automaticPresenceSimulation: true,
      },
    })

    const noPrfOutcome = await pageNoPrf.evaluate(async () => {
      const h = window.__mrbuckHarness!
      const setup = await h.vault.setupVault({
        passphrase: 'no-prf-fallback-passphrase',
        rpId: window.location.hostname,
        enableBiometricIfSupported: true,
      })
      h.vault.lock()
      await h.vault.unlockWithPassphrase('no-prf-fallback-passphrase')
      return {
        biometricEnrolled: setup.biometricEnrolled,
        biometricReason: setup.biometricReason,
        unlockedWithPassphrase: h.vault.isUnlocked(),
      }
    })
    expect(noPrfOutcome.biometricEnrolled).toBe(false)
    expect(noPrfOutcome.unlockedWithPassphrase).toBe(true)
    await contextNoPrf.close()
  })

  it('restores a 10,000-row synthetic vault in real Chrome IndexedDB across both recovery routes and survives quota/corruption faults', async () => {
    const dataset = generateSyntheticVaultDataset(10_000)

    // Source browser context
    const srcContext = await browser.newContext()
    const { page: srcPage, networkViolations, consoleViolations } = await openMonitoredPage(srcContext)

    const srcResult = await srcPage.evaluate(async ({ items, pairedPeers }) => {
      const h = window.__mrbuckHarness!
      const setup = await h.vault.setupVault({
        passphrase: 'chrome-10k-passphrase-2026',
        backupReminder: { enabled: true, intervalDays: 14 },
      })
      const t0 = performance.now()
      await h.seedRecordsBatch(items)
      const seedMs = performance.now() - t0
      for (const peer of pairedPeers) {
        await h.addPairedPeer(peer)
      }
      const t1 = performance.now()
      const exported = await h.exportBackupBase64()
      const exportMs = performance.now() - t1
      return {
        vaultId: setup.vaultId,
        deviceId: setup.deviceId,
        recoveryKey: setup.recoveryKey,
        kdfParams: setup.kdfParams,
        seedMs,
        exportMs,
        backupB64: exported.b64,
        backupBytes: exported.byteLength,
        totalRecords: exported.totalRecords,
      }
    }, dataset)

    expect(srcResult.totalRecords).toBe(10_069)
    await srcContext.close()

    // Clean device 1: Restore via PASSPHRASE in brand-new isolated browser context
    const cleanPassCtx = await browser.newContext()
    const { page: passPage } = await openMonitoredPage(cleanPassCtx)
    const passResult = await passPage.evaluate(async ({ backupB64, sourceDeviceId }) => {
      const h = window.__mrbuckHarness!
      const t0 = performance.now()
      const { preview, committed } = await h.stageAndCommitRestore({
        backupB64,
        credential: { kind: 'passphrase', passphrase: 'chrome-10k-passphrase-2026' },
      })
      const restoreMs = performance.now() - t0
      const all = await h.vault.listRecords()
      const txFirst = await h.vault.getRecord<{ merchant: string; marker: string }>('transaction', 'tx-00001')
      const txLast = await h.vault.getRecord<{ amountMinor: number }>('transaction', 'tx-10000')
      const device = await h.vault.getDeviceLocalIdentity()
      const reminder = await h.vault.getBackupReminderStatus()

      // Test quota rollback & corrupt backup leave restored vault intact
      const countBeforeFault = all.length
      h.injectDexieFault('abort-quota-replace')
      let quotaCode = ''
      try {
        await h.stageAndCommitRestore({
          backupB64,
          credential: { kind: 'passphrase', passphrase: 'chrome-10k-passphrase-2026' },
        })
      } catch (err) {
        quotaCode = (err as { code?: string }).code ?? String(err)
      }
      h.injectDexieFault('none')

      // Truncated backup rejected without touching live vault
      let truncCode = ''
      try {
        await h.stageBackupOnly(backupB64.slice(0, 64), {
          kind: 'passphrase',
          passphrase: 'chrome-10k-passphrase-2026',
        })
      } catch (err) {
        truncCode = (err as { code?: string }).code ?? String(err)
      }

      const countAfterFaults = (await h.vault.listRecords()).length
      return {
        restoreMs,
        previewTotal: preview.incomingTotalRecords,
        committedTotal: committed.restoredTotalRecords,
        activePairingIdentities: committed.activePairingIdentities,
        devicePairedPeersCount: device?.pairedPeers.length ?? -1,
        newDeviceIdDifferent: device?.deviceId !== sourceDeviceId,
        txFirst: txFirst?.payload,
        txLast: txLast?.payload,
        reminderReason: reminder.reason,
        quotaCode,
        truncCode,
        intactAfterFaults: countBeforeFault === countAfterFaults && countAfterFaults === 10_069,
      }
    }, { backupB64: srcResult.backupB64, sourceDeviceId: srcResult.deviceId })

    expect(passResult.previewTotal).toBe(10_069)
    expect(passResult.committedTotal).toBe(10_069)
    expect(passResult.activePairingIdentities).toBe(0)
    expect(passResult.devicePairedPeersCount).toBe(0)
    expect(passResult.newDeviceIdDifferent).toBe(true)
    expect(passResult.txFirst?.marker).toBe('SGD-CANARY-9918')
    expect(passResult.txLast?.amountMinor).toBe(-((9999 % 97) * 100 + 50))
    expect(passResult.reminderReason).toBe('up_to_date')
    expect(passResult.quotaCode).toBe('STORAGE_QUOTA_EXCEEDED')
    expect(['BACKUP_TRUNCATED', 'BACKUP_CORRUPT']).toContain(passResult.truncCode)
    expect(passResult.intactAfterFaults).toBe(true)
    await cleanPassCtx.close()

    // Clean device 2: Restore via RECOVERY KEY in brand-new isolated browser context + diagnose key without copy first!
    const cleanRecCtx = await browser.newContext()
    const { page: recPage } = await openMonitoredPage(cleanRecCtx)
    const recResult = await recPage.evaluate(async ({ backupB64, recoveryKey, sourceDeviceId }) => {
      const h = window.__mrbuckHarness!
      const noCopyGuidance = await h.vault.diagnoseRecovery({
        hasBackupFile: false,
        recoveryKeyInput: recoveryKey,
      })

      const t0 = performance.now()
      const { preview, committed } = await h.stageAndCommitRestore({
        backupB64,
        credential: { kind: 'recovery-key', recoveryKey },
        commitOptions: { newPassphrase: 'chrome-restored-new-passphrase' },
      })
      const restoreMs = performance.now() - t0
      const device = await h.vault.getDeviceLocalIdentity()

      // Lock, verify zero canaries in locked Chrome IndexedDB, and unlock with the newly set passphrase
      h.vault.lock()
      const rawDump = await h.dumpAllStorageText()
      await h.vault.unlockWithPassphrase('chrome-restored-new-passphrase')
      const count = (await h.vault.listRecords()).length

      return {
        noCopyStatus: noCopyGuidance.status,
        noCopyRecoverable: noCopyGuidance.recoverable,
        restoreMs,
        previewTotal: preview.incomingTotalRecords,
        committedTotal: committed.restoredTotalRecords,
        activePairingIdentities: committed.activePairingIdentities,
        devicePairedPeersCount: device?.pairedPeers.length ?? -1,
        newDeviceIdDifferent: device?.deviceId !== sourceDeviceId,
        rawIndexedDbText: rawDump.indexedDb,
        unlockedCount: count,
      }
    }, {
      backupB64: srcResult.backupB64,
      recoveryKey: srcResult.recoveryKey,
      sourceDeviceId: srcResult.deviceId,
    })

    expect(recResult.noCopyStatus).toBe('KEY_WITHOUT_SURVIVING_COPY')
    expect(recResult.noCopyRecoverable).toBe(false)
    expect(recResult.previewTotal).toBe(10_069)
    expect(recResult.committedTotal).toBe(10_069)
    expect(recResult.activePairingIdentities).toBe(0)
    expect(recResult.devicePairedPeersCount).toBe(0)
    expect(recResult.newDeviceIdDifferent).toBe(true)
    expect(recResult.unlockedCount).toBe(10_069)
    for (const canary of SYNTHETIC_FINANCIAL_CANARIES) {
      expect(recResult.rawIndexedDbText).not.toContain(canary)
    }

    expect(networkViolations).toEqual([])
    expect(consoleViolations).toEqual([])

    console.log(
      `[Phase2-Chrome-Benchmark] real Chrome IndexedDB 10k-row: kdf=${Math.round(srcResult.kdfParams.memLimitBytes / (1024 * 1024))}MiB/ops=${srcResult.kdfParams.opsLimit} seed=${srcResult.seedMs.toFixed(1)}ms export=${srcResult.exportMs.toFixed(1)}ms backupBytes=${srcResult.backupBytes} restorePass=${passResult.restoreMs.toFixed(1)}ms restoreRecovery=${recResult.restoreMs.toFixed(1)}ms`,
    )
    await cleanRecCtx.close()
  })
})
