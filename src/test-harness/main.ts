import {
  DexieVaultStorage,
  LibsodiumCryptoEngine,
  SystemClock,
  VaultService,
  WebAuthnPrfAdapter,
  formatBiometricFallbackGuidance,
  type Argon2idParams,
  type BackupReminderConfig,
  type CommitRestoreOptions,
  type PairedPeerTrust,
  type RestoreCredential,
  type StagedBackupRestore,
  type VaultCollection,
} from '../index.ts'

const DEFAULT_DB_NAME = 'mrbuck-phase2-harness-v1'

interface HarnessController {
  readonly dbName: string
  readonly crypto: LibsodiumCryptoEngine
  readonly storage: DexieVaultStorage
  readonly biometric: WebAuthnPrfAdapter
  readonly vault: VaultService
  recreateService(options?: {
    readonly dbName?: string
    readonly kdfParamsOverride?: Argon2idParams
    readonly allowTestFloor?: boolean
  }): Promise<void>
  injectDexieFault(mode: 'none' | 'quota-put' | 'quota-replace' | 'abort-quota-replace'): void
  dumpAllIndexedDbPlaintextText(): Promise<string>
  dumpAllStorageText(): Promise<{
    readonly indexedDb: string
    readonly localStorage: string
    readonly sessionStorage: string
    readonly cacheStorage: string
    readonly href: string
  }>
  exportBackupBase64(): Promise<{ readonly b64: string; readonly byteLength: number; readonly totalRecords: number }>
  stageAndCommitRestore(params: {
    readonly backupB64: string
    readonly credential: RestoreCredential
    readonly commitOptions?: CommitRestoreOptions
  }): Promise<{
    readonly preview: StagedBackupRestore['preview']
    readonly committed: Awaited<ReturnType<VaultService['commitStagedRestore']>>
  }>
  stageBackupOnly(backupB64: string, credential: RestoreCredential): Promise<StagedBackupRestore['preview']>
  seedRecordsBatch(
    items: readonly {
      readonly collection: VaultCollection
      readonly id: string
      readonly payload: Record<string, unknown>
    }[],
  ): Promise<number>
  addPairedPeer(peer: PairedPeerTrust): Promise<void>
  configureReminder(patch: Partial<BackupReminderConfig>): Promise<BackupReminderConfig>
}

declare global {
  interface Window {
    __mrbuckHarness?: HarnessController
  }
}

const outputEl = document.getElementById('statusOutput')
const passphraseEl = document.getElementById('passphrase') as HTMLInputElement | null
const recoveryEl = document.getElementById('recoveryKey') as HTMLInputElement | null

function showStatus(data: unknown): void {
  if (!outputEl) return
  outputEl.textContent = typeof data === 'string' ? data : JSON.stringify(data, null, 2)
}

function bytesToStringForScan(value: unknown, out: string[]): void {
  if (value === null || value === undefined) return
  if (typeof value === 'string') {
    out.push(value)
    return
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    out.push(String(value))
    return
  }
  if (value instanceof Uint8Array || ArrayBuffer.isView(value)) {
    const u8 = new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
    out.push(new TextDecoder('utf-8', { fatal: false }).decode(u8))
    return
  }
  if (value instanceof ArrayBuffer) {
    out.push(new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(value)))
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) bytesToStringForScan(item, out)
    return
  }
  if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out.push(k)
      bytesToStringForScan(v, out)
    }
  }
}

async function dumpAllIndexedDb(dbName: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName)
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      const storeNames = Array.from(db.objectStoreNames)
      if (storeNames.length === 0) {
        db.close()
        resolve('')
        return
      }
      const tx = db.transaction(storeNames, 'readonly')
      const chunks: string[] = []
      let pending = storeNames.length
      for (const name of storeNames) {
        chunks.push(name)
        const store = tx.objectStore(name)
        const getAllReq = store.getAll()
        const getAllKeysReq = store.getAllKeys()
        getAllKeysReq.onsuccess = () => bytesToStringForScan(getAllKeysReq.result, chunks)
        getAllReq.onsuccess = () => {
          bytesToStringForScan(getAllReq.result, chunks)
          pending -= 1
          if (pending === 0) {
            db.close()
            resolve(chunks.join('\n'))
          }
        }
        getAllReq.onerror = () => {
          db.close()
          reject(getAllReq.error)
        }
      }
    }
  })
}

async function dumpCacheStorageText(): Promise<string> {
  if (typeof caches === 'undefined') return ''
  const names = await caches.keys()
  const out: string[] = []
  for (const name of names) {
    out.push(name)
    const cache = await caches.open(name)
    const reqs = await cache.keys()
    for (const req of reqs) {
      out.push(req.url)
      const res = await cache.match(req)
      if (res) {
        const text = await res.clone().text().catch(() => '')
        out.push(text)
      }
    }
  }
  return out.join('\n')
}

async function createController(dbName = DEFAULT_DB_NAME): Promise<HarnessController> {
  let activeDbName = dbName
  let cryptoEngine = new LibsodiumCryptoEngine()
  let storage = new DexieVaultStorage(activeDbName)
  const biometric = new WebAuthnPrfAdapter()
  const clock = new SystemClock()
  let vault = new VaultService({
    crypto: cryptoEngine,
    storage,
    clock,
    biometric,
  })
  await vault.init()

  const controller: HarnessController = {
    get dbName() {
      return activeDbName
    },
    get crypto() {
      return cryptoEngine
    },
    get storage() {
      return storage
    },
    biometric,
    get vault() {
      return vault
    },
    async recreateService(options) {
      await vault.dispose()
      activeDbName = options?.dbName ?? activeDbName
      cryptoEngine = new LibsodiumCryptoEngine()
      storage = new DexieVaultStorage(activeDbName)
      vault = new VaultService({
        crypto: cryptoEngine,
        storage,
        clock,
        biometric,
        ...(options?.kdfParamsOverride ? { kdfParamsOverride: options.kdfParamsOverride } : {}),
        ...(options?.allowTestFloor ? { kdfPolicy: { allowTestFloor: true } } : {}),
      })
      await vault.init()
    },
    injectDexieFault(mode) {
      if (mode === 'none') {
        storage.setFaultHook(null)
        return
      }
      storage.setFaultHook((op) => {
        if (mode === 'quota-put' && op === 'putRecords') {
          const err = new DOMException('Simulated quota exceeded', 'QuotaExceededError')
          throw err
        }
        if (mode === 'quota-replace' && op === 'replaceVault') {
          const err = new DOMException('Simulated quota exceeded on replace', 'QuotaExceededError')
          throw err
        }
        if (mode === 'abort-quota-replace' && op === 'replaceVault') {
          const inner = new DOMException('Simulated inner quota exceeded', 'QuotaExceededError')
          const abort = Object.assign(new DOMException('Transaction aborted', 'AbortError'), {
            inner,
          })
          throw abort
        }
      })
    },
    async dumpAllIndexedDbPlaintextText() {
      return dumpAllIndexedDb(activeDbName)
    },
    async dumpAllStorageText() {
      const localItems: string[] = []
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (k !== null) localItems.push(`${k}=${localStorage.getItem(k) ?? ''}`)
      }
      const sessionItems: string[] = []
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i)
        if (k !== null) sessionItems.push(`${k}=${sessionStorage.getItem(k) ?? ''}`)
      }
      return {
        indexedDb: await dumpAllIndexedDb(activeDbName),
        localStorage: localItems.join('\n'),
        sessionStorage: sessionItems.join('\n'),
        cacheStorage: await dumpCacheStorageText(),
        href: window.location.href,
      }
    },
    async exportBackupBase64() {
      const exported = await vault.exportEncryptedBackup()
      return {
        b64: cryptoEngine.toBase64(exported.bytes),
        byteLength: exported.bytes.byteLength,
        totalRecords: exported.totalRecords,
      }
    },
    async stageAndCommitRestore(params) {
      const bytes = cryptoEngine.fromBase64(params.backupB64)
      const staged = await vault.stageBackupRestore(bytes, params.credential)
      const committed = await vault.commitStagedRestore(staged, params.commitOptions)
      return { preview: staged.preview, committed }
    },
    async stageBackupOnly(backupB64, credential) {
      const bytes = cryptoEngine.fromBase64(backupB64)
      const staged = await vault.stageBackupRestore(bytes, credential)
      return staged.preview
    },
    async seedRecordsBatch(items) {
      const saved = await vault.putRecordsBatch(items)
      return saved.length
    },
    async addPairedPeer(peer) {
      await vault.addLocalPairedPeerTrust(peer)
    },
    async configureReminder(patch) {
      return vault.updateBackupReminderConfig(patch)
    },
  }

  return controller
}

let lastExportedBackupBytes: Uint8Array | null = null

createController()
  .then((controller) => {
    window.__mrbuckHarness = controller
    const category = document.getElementById('planningCategory') as HTMLInputElement
    controller.vault.onLock(()=>{ category.value='' })
    category.addEventListener('input',()=>{
      if (!controller.vault.isUnlocked()) category.value=''
      else controller.vault.touch()
    })
    document.getElementById('addPlanningCategory')?.addEventListener('click',async ()=>{
      const {addPlanningCategory} = await import('./planning.ts')
      await addPlanningCategory(controller.vault)
    })
    document.getElementById('openPlan')?.addEventListener('click', async () => {
      const { startPlanning } = await import('./planning.ts')
      await startPlanning(controller.vault, document.getElementById('planning')!,
        (document.getElementById('planMonth') as HTMLInputElement).value)
    })
    document.getElementById('openStatements')?.addEventListener('click', async () => {
      const { startStatements } = await import('./statements.ts')
      await startStatements(controller.vault, document.getElementById('statementReview')!)
    })

    document.getElementById('btnSetup')?.addEventListener('click', async () => {
      try {
        const pass = passphraseEl?.value ?? ''
        const res = await controller.vault.setupVault({
          passphrase: pass,
          rpId: window.location.hostname,
        })
        if (recoveryEl) recoveryEl.value = res.recoveryKey
        showStatus({ action: 'setupVault', ...res })
      } catch (error) {
        showStatus({ action: 'setupVault', error: String(error) })
      }
    })

    document.getElementById('btnLock')?.addEventListener('click', () => {
      controller.vault.lock()
      showStatus({
        action: 'lock',
        unlocked: controller.vault.isUnlocked(),
        projectionCacheSize: controller.vault.getDecryptedProjectionCacheSize(),
      })
    })

    document.getElementById('btnUnlockPass')?.addEventListener('click', async () => {
      try {
        await controller.vault.unlockWithPassphrase(passphraseEl?.value ?? '')
        showStatus({ action: 'unlockWithPassphrase', unlocked: controller.vault.isUnlocked() })
      } catch (error) {
        showStatus({ action: 'unlockWithPassphrase', error: String(error) })
      }
    })

    document.getElementById('btnUnlockRecovery')?.addEventListener('click', async () => {
      try {
        await controller.vault.unlockWithRecoveryKey(recoveryEl?.value ?? '')
        showStatus({ action: 'unlockWithRecoveryKey', unlocked: controller.vault.isUnlocked() })
      } catch (error) {
        showStatus({ action: 'unlockWithRecoveryKey', error: String(error) })
      }
    })

    document.getElementById('btnDetectPrf')?.addEventListener('click', async () => {
      const cap = await controller.vault.getBiometricCapability()
      showStatus({
        action: 'detectBiometric',
        capability: cap,
        guidance: formatBiometricFallbackGuidance(cap),
      })
    })

    document.getElementById('btnEnrollPrf')?.addEventListener('click', async () => {
      try {
        const wrapper = await controller.vault.enrollBiometricUnlock(window.location.hostname)
        showStatus({ action: 'enrollBiometricUnlock', enrolled: true, wrapperId: wrapper.id })
      } catch (error) {
        showStatus({ action: 'enrollBiometricUnlock', error: String(error) })
      }
    })

    document.getElementById('btnUnlockPrf')?.addEventListener('click', async () => {
      try {
        await controller.vault.unlockWithBiometric()
        showStatus({ action: 'unlockWithBiometric', unlocked: controller.vault.isUnlocked() })
      } catch (error) {
        showStatus({ action: 'unlockWithBiometric', error: String(error) })
      }
    })

    document.getElementById('btnSeedCanary')?.addEventListener('click', async () => {
      try {
        const rec = await controller.vault.putRecord('transaction', 'tx-manual-canary-1', {
          merchant: 'Kopi stall DBS Multiplier 8821',
          amountMinor: -450,
          currency: 'SGD',
          postedDate: '2026-12-22',
          note: 'SGD-CANARY-9918',
        })
        showStatus({ action: 'seedCanary', recordId: rec.id, version: rec.recordVersion })
      } catch (error) {
        showStatus({ action: 'seedCanary', error: String(error) })
      }
    })

    document.getElementById('btnExportBackup')?.addEventListener('click', async () => {
      try {
        const exported = await controller.vault.exportEncryptedBackup()
        lastExportedBackupBytes = exported.bytes
        showStatus({
          action: 'exportEncryptedBackup',
          backupId: exported.header.backupId,
          byteLength: lastExportedBackupBytes.byteLength,
          totalRecords: exported.totalRecords,
        })
      } catch (error) {
        showStatus({ action: 'exportEncryptedBackup', error: String(error) })
      }
    })

    document.getElementById('btnDiagnoseNoCopy')?.addEventListener('click', async () => {
      const diag = await controller.vault.diagnoseRecovery({
        hasBackupFile: false,
        recoveryKeyInput: recoveryEl?.value ?? '',
      })
      showStatus({ action: 'diagnoseRecovery', ...diag })
    })

    document.getElementById('btnResetDb')?.addEventListener('click', async () => {
      controller.vault.lock()
      await controller.storage.deleteDatabase()
      await controller.recreateService()
      showStatus({ action: 'resetDb', initialized: await controller.vault.isInitialized() })
    })

    showStatus({ status: 'ready', dbName: controller.dbName })
  })
  .catch((error) => {
    showStatus({ status: 'init_error', error: String(error) })
  })
