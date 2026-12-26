import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  DexieVaultStorage,
  LibsodiumCryptoEngine,
  SystemClock,
  VaultService,
  WebAuthnPrfAdapter,
  type Argon2idParams,
  type BackupReminderConfig,
  type BackupReminderStatus,
  type BiometricCapability,
  type CommitRestoreOptions,
  type RecoveryGuidance,
  type RestoreCredential,
  type StagedBackupRestore,
  type VaultSetupInput,
  type VaultSetupResult,
} from '../../index.ts'
import { LedgerVault, onJournal } from '../../adapters/storage/ledger-vault.ts'
import { openPlanning } from '../../adapters/storage/planning-vault.ts'
import { UiPrefsVault } from '../../adapters/storage/ui-prefs-vault.ts'
import { openReview } from '../../adapters/statements/session.ts'
import { openReplica } from '../../adapters/replication/replica.ts'
import type { Change, Ledger } from '../../domain/ledger.ts'
import type { Plan, Profile } from '../../domain/planning/budget.ts'
import {
  CATEGORY_STARTER_COLOURS,
  cashFlowBreakdown,
  createDefaultUiPreferences,
  evaluateAccountCoverage,
  type CashFlowBreakdown,
  type CoverageProjection,
  type UiPreferences,
} from '../../domain/presentation.ts'

export type AppRoute = 'dashboard' | 'budget' | 'cashflow' | 'statements' | 'goals' | 'settings'

export type PlanningSnapshot = ReturnType<Awaited<ReturnType<typeof openPlanning>>['view']>

export const ROUTE_TITLES: Readonly<Record<AppRoute, string>> = {
  dashboard: 'Dashboard',
  budget: 'Budget Review',
  cashflow: 'Inflows & Outflows',
  statements: 'Statements',
  goals: 'Goals & Close',
  settings: 'Backup & Sync',
}

function defaultMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function createVaultBundle(): {
  vault: VaultService
  storage: DexieVaultStorage
  crypto: LibsodiumCryptoEngine
  clock: SystemClock
  dbName: string
} {
  // Production builds dead-code-eliminate test hooks; dev/test servers may inject isolated DB & fast test KDF.
  const testConfig = import.meta.env.PROD
    ? undefined
    : (window as unknown as {
        __MRBUCK_APP_TEST__?: {
          dbName?: string
          kdfParamsOverride?: Argon2idParams
          allowTestFloor?: boolean
          initialMonth?: string
        }
      }).__MRBUCK_APP_TEST__

  const dbName = testConfig?.dbName ?? 'mrbuck-vault-v1'
  const storage = new DexieVaultStorage(dbName)
  const crypto = new LibsodiumCryptoEngine()
  const clock = new SystemClock()
  const biometric = new WebAuthnPrfAdapter()
  const vault = new VaultService({
    crypto,
    storage,
    clock,
    biometric,
    ...(testConfig?.kdfParamsOverride ? { kdfParamsOverride: testConfig.kdfParamsOverride } : {}),
    ...(testConfig?.allowTestFloor ? { kdfPolicy: { allowTestFloor: true } } : {}),
  })
  return { vault, storage, crypto, clock, dbName }
}

export interface AppContextValue {
  readonly ready: boolean
  readonly initialized: boolean
  readonly unlocked: boolean
  readonly offline: boolean
  readonly activeRoute: AppRoute
  readonly setActiveRoute: (route: AppRoute) => void
  readonly activeMonth: string
  readonly setActiveMonth: (month: string) => void
  readonly ledger: Ledger | null
  readonly planView: PlanningSnapshot | null
  readonly activePlan: Plan | null
  readonly activeProfile: Profile | null
  readonly uiPrefs: UiPreferences
  readonly coverage: CoverageProjection | null
  readonly cashFlow: CashFlowBreakdown | null
  readonly reminderStatus: BackupReminderStatus | null
  readonly reminderConfig: BackupReminderConfig | null
  readonly biometricCap: BiometricCapability | null
  readonly biometricEnrolled: boolean
  readonly inactivityTimeoutMs: number | null
  readonly aiModelFiles: readonly File[]
  readonly setAiModelFiles: (files: readonly File[]) => void
  readonly pendingRecoveryKey: string | null
  readonly acknowledgeRecoveryKey: () => void
  readonly pendingImportAccount: string | null
  readonly setPendingImportAccount: (account: string | null) => void
  readonly notice: string | null
  readonly error: string | null
  readonly announce: (message: string) => void
  readonly clearNotice: () => void
  readonly reportError: (message: string) => void
  readonly clearError: () => void
  readonly refresh: () => Promise<void>
  readonly setupVault: (input: VaultSetupInput) => Promise<VaultSetupResult>
  readonly unlockPassphrase: (passphrase: string) => Promise<void>
  readonly unlockRecovery: (recoveryKey: string) => Promise<void>
  readonly unlockBiometric: () => Promise<void>
  readonly enrollBiometric: () => Promise<void>
  readonly lockVault: () => void
  readonly commitLedgerChanges: (changes: readonly Change[], expectedRevision?: number) => Promise<Ledger>
  readonly addStarterCategories: () => Promise<void>
  readonly saveUiPrefs: (next: UiPreferences | ((prev: UiPreferences) => UiPreferences)) => Promise<UiPreferences>
  readonly exportBackup: () => Promise<{ bytes: Uint8Array; filename: string; totalRecords: number }>
  readonly stageRestore: (bytes: Uint8Array, credential: RestoreCredential) => Promise<StagedBackupRestore>
  readonly commitRestore: (staged: StagedBackupRestore, options?: CommitRestoreOptions) => Promise<void>
  readonly diagnoseRecovery: (recoveryKeyInput?: string, hasBackupFile?: boolean) => Promise<RecoveryGuidance>
  readonly updateReminderConfig: (patch: Partial<BackupReminderConfig>) => Promise<void>
  readonly snoozeBackupReminder: (days: number) => Promise<void>
  readonly updateInactivityTimeout: (ms: number) => Promise<void>
  readonly openPlanningSession: (month?: string) => Promise<Awaited<ReturnType<typeof openPlanning>>>
  readonly openStatementReview: () => Promise<Awaited<ReturnType<typeof openReview>>>
  readonly openVaultReplica: () => Promise<Awaited<ReturnType<typeof openReplica>>>
  readonly vault: VaultService
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { readonly children: ReactNode }) {
  const bundleRef = useRef<ReturnType<typeof createVaultBundle> | null>(null)
  if (!bundleRef.current) {
    bundleRef.current = createVaultBundle()
  }
  const { vault, clock } = bundleRef.current

  const initialMonth = import.meta.env.PROD
    ? defaultMonth()
    : ((window as unknown as { __MRBUCK_APP_TEST__?: { initialMonth?: string } }).__MRBUCK_APP_TEST__?.initialMonth ??
        defaultMonth())

  const [ready, setReady] = useState(false)
  const [initialized, setInitialized] = useState(false)
  const [unlocked, setUnlocked] = useState(false)
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false)
  const [activeRoute, setActiveRouteState] = useState<AppRoute>('dashboard')
  const [activeMonth, setActiveMonthState] = useState<string>(initialMonth)
  const [ledger, setLedger] = useState<Ledger | null>(null)
  const [planView, setPlanView] = useState<PlanningSnapshot | null>(null)
  const [uiPrefs, setUiPrefs] = useState<UiPreferences>(createDefaultUiPreferences())
  const [reminderStatus, setReminderStatus] = useState<BackupReminderStatus | null>(null)
  const [reminderConfig, setReminderConfig] = useState<BackupReminderConfig | null>(null)
  const [biometricCap, setBiometricCap] = useState<BiometricCapability | null>(null)
  const [biometricEnrolled, setBiometricEnrolled] = useState(false)
  const [inactivityTimeoutMs, setInactivityTimeoutMs] = useState<number | null>(null)
  const [aiModelFiles, setAiModelFiles] = useState<readonly File[]>([])
  const [pendingRecoveryKey, setPendingRecoveryKey] = useState<string | null>(null)
  const [pendingImportAccount, setPendingImportAccount] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const activeMonthRef = useRef(activeMonth)
  activeMonthRef.current = activeMonth
  const ledgerRef = useRef<Ledger | null>(null)
  ledgerRef.current = ledger
  const uiPrefsRef = useRef<UiPreferences>(uiPrefs)
  uiPrefsRef.current = uiPrefs
  const loadSeqRef = useRef(0)

  const announce = useCallback((message: string) => {
    setError(null)
    setNotice(message)
  }, [])

  const clearNotice = useCallback(() => setNotice(null), [])
  const reportError = useCallback((message: string) => setError(message), [])
  const clearError = useCallback(() => setError(null), [])

  const setActiveRoute = useCallback(
    (route: AppRoute) => {
      setActiveRouteState(route)
      if (vault.isUnlocked()) vault.touch()
    },
    [vault],
  )

  const wipeDecryptedState = useCallback(() => {
    loadSeqRef.current += 1
    setUnlocked(false)
    setLedger(null)
    ledgerRef.current = null
    setPlanView(null)
    const defaults = createDefaultUiPreferences()
    setUiPrefs(defaults)
    uiPrefsRef.current = defaults
    setReminderStatus(null)
    setReminderConfig(null)
    setInactivityTimeoutMs(null)
    setAiModelFiles([])
    setPendingRecoveryKey(null)
    setPendingImportAccount(null)
    setError(null)
  }, [])

  const loadUnlockedData = useCallback(
    async (monthOverride?: string) => {
      if (!vault.isUnlocked()) {
        wipeDecryptedState()
        return
      }
      const seq = ++loadSeqRef.current
      const targetMonth = monthOverride ?? activeMonthRef.current
      const book = new LedgerVault(vault)
      const prefsStore = new UiPrefsVault(vault)
      const [loadedLedger, loadedPrefs, settings, remStatus, enrolled] = await Promise.all([
        book.read(),
        prefsStore.read(),
        vault.getSecuritySettings(),
        vault.getBackupReminderStatus(),
        vault.hasBiometricWrapper(),
      ])

      let snapshot: PlanningSnapshot | null = null
      try {
        const planningSession = await openPlanning(vault, targetMonth)
        snapshot = planningSession.view()
        planningSession.cancel()
      } catch {
        snapshot = null
      }

      if (!vault.isUnlocked() || seq !== loadSeqRef.current) {
        if (!vault.isUnlocked()) wipeDecryptedState()
        return
      }
      setLedger(loadedLedger)
      ledgerRef.current = loadedLedger
      setUiPrefs(loadedPrefs)
      uiPrefsRef.current = loadedPrefs
      setPlanView(snapshot)
      setReminderConfig(settings.backupReminder)
      setInactivityTimeoutMs(settings.inactivityTimeoutMs)
      setReminderStatus(remStatus)
      setBiometricEnrolled(enrolled)
      setUnlocked(true)
      setInitialized(true)
    },
    [vault, wipeDecryptedState],
  )

  useEffect(() => {
    let active = true
    ;(async () => {
      await vault.init()
      const [isInit, cap, hasBio] = await Promise.all([
        vault.isInitialized(),
        vault.getBiometricCapability(),
        vault.hasBiometricWrapper(),
      ])
      if (!active) return
      setInitialized(isInit)
      setBiometricCap(cap)
      setBiometricEnrolled(hasBio)
      setReady(true)
    })().catch(() => {
      if (active) {
        setError('Could not initialize local encrypted storage.')
        setReady(true)
      }
    })

    const unLock = vault.onLock(() => {
      wipeDecryptedState()
      setNotice('Vault locked. Decrypted records cleared from memory.')
    })

    const unJournal = onJournal(vault, () => {
      if (vault.isUnlocked()) {
        void loadUnlockedData()
      }
    })

    const onOnline = () => setOffline(false)
    const onOffline = () => setOffline(true)
    const onPageHide = () => {
      if (vault.isUnlocked()) vault.lock()
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('pagehide', onPageHide)

    return () => {
      active = false
      unLock()
      unJournal()
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [vault, loadUnlockedData, wipeDecryptedState])

  // Update document title on view switch (WCAG 2.4.2)
  useEffect(() => {
    if (!unlocked) {
      document.title = initialized ? 'Unlock Vault | MrBuck' : 'Private Setup | MrBuck'
    } else {
      document.title = `${ROUTE_TITLES[activeRoute]} | MrBuck`
    }
  }, [activeRoute, initialized, unlocked])

  const setActiveMonth = useCallback(
    (month: string) => {
      if (!/^\d{4}-\d{2}$/.test(month)) return
      setActiveMonthState(month)
      activeMonthRef.current = month
      if (vault.isUnlocked()) {
        vault.touch()
        void loadUnlockedData(month)
      }
    },
    [vault, loadUnlockedData],
  )

  const setupVault = useCallback(
    async (input: VaultSetupInput) => {
      const res = await vault.setupVault({ ...input, rpId: input.rpId ?? window.location.hostname })
      setPendingRecoveryKey(res.recoveryKey)
      await loadUnlockedData()
      announce('Encrypted local vault created. Save your recovery key safely.')
      return res
    },
    [vault, loadUnlockedData, announce],
  )

  const acknowledgeRecoveryKey = useCallback(() => {
    setPendingRecoveryKey(null)
  }, [])

  const unlockPassphrase = useCallback(
    async (passphrase: string) => {
      await vault.unlockWithPassphrase(passphrase)
      await loadUnlockedData()
      announce('Vault unlocked locally.')
    },
    [vault, loadUnlockedData, announce],
  )

  const unlockRecovery = useCallback(
    async (recoveryKey: string) => {
      await vault.unlockWithRecoveryKey(recoveryKey)
      await loadUnlockedData()
      announce('Vault unlocked with recovery key.')
    },
    [vault, loadUnlockedData, announce],
  )

  const unlockBiometric = useCallback(async () => {
    await vault.unlockWithBiometric()
    await loadUnlockedData()
    announce('Vault unlocked with biometric credential.')
  }, [vault, loadUnlockedData, announce])

  const enrollBiometric = useCallback(async () => {
    await vault.enrollBiometricUnlock(window.location.hostname)
    setBiometricEnrolled(true)
    announce('Biometric unlock enrolled. Passphrase fallback stays active.')
  }, [vault, announce])

  const lockVault = useCallback(() => {
    vault.lock()
  }, [vault])

  const commitLedgerChanges = useCallback(
    async (changes: readonly Change[], expectedRevision?: number) => {
      const book = new LedgerVault(vault)
      const revision = expectedRevision ?? ledgerRef.current?.revision ?? (await book.read()).revision
      const next = await book.commit(revision, changes, true)
      await loadUnlockedData()
      return next
    },
    [vault, loadUnlockedData],
  )

  const addStarterCategories = useCallback(async () => {
    const book = new LedgerVault(vault)
    const current = ledgerRef.current ?? (await book.read())
    const existing = new Set(current.categories().map((c) => c.id))
    const allStarters: readonly Change[] = [
      { type: 'category', id: 'transport', name: 'Transport', colour: CATEGORY_STARTER_COLOURS.transport! },
      { type: 'category', id: 'food', name: 'Food & Dining', colour: CATEGORY_STARTER_COLOURS.food! },
      { type: 'category', id: 'health', name: 'Health', colour: CATEGORY_STARTER_COLOURS.health! },
      { type: 'category', id: 'shopping', name: 'Shopping', colour: CATEGORY_STARTER_COLOURS.shopping! },
      { type: 'category', id: 'bills', name: 'Bills & Commitments', colour: CATEGORY_STARTER_COLOURS.bills! },
      { type: 'category', id: 'salary', name: 'Income & Salary', colour: CATEGORY_STARTER_COLOURS.salary! },
    ]
    const starters = allStarters.filter((c) => c.type === 'category' && !existing.has(c.id))
    if (starters.length === 0) {
      announce('Starter categories are already present.')
      return
    }
    await book.commit(current.revision, starters, true)
    await loadUnlockedData()
    announce('Starter categories added to your encrypted ledger.')
  }, [vault, loadUnlockedData, announce])

  const prefsWriteRef = useRef<Promise<unknown>>(Promise.resolve())
  const saveUiPrefs = useCallback(
    async (nextOrUpdater: UiPreferences | ((prev: UiPreferences) => UiPreferences)) => {
      const next =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(uiPrefsRef.current) : nextOrUpdater
      uiPrefsRef.current = next
      setUiPrefs(next)
      const job = prefsWriteRef.current.then(() => new UiPrefsVault(vault).save(next))
      prefsWriteRef.current = job.catch(() => {})
      try {
        return await job
      } catch (err) {
        if (vault.isUnlocked()) {
          const persisted = await new UiPrefsVault(vault).read().catch(() => createDefaultUiPreferences())
          uiPrefsRef.current = persisted
          setUiPrefs(persisted)
        }
        throw err
      }
    },
    [vault],
  )

  const exportBackup = useCallback(async () => {
    const exported = await vault.exportEncryptedBackup()
    await loadUnlockedData()
    const stamp = exported.header.createdAt.slice(0, 10)
    return {
      bytes: exported.bytes,
      filename: `mrbuck-backup-${stamp}.mrbuck-backup`,
      totalRecords: exported.totalRecords,
    }
  }, [vault, loadUnlockedData])

  const stageRestore = useCallback(
    async (bytes: Uint8Array, credential: RestoreCredential) => vault.stageBackupRestore(bytes, credential),
    [vault],
  )

  const commitRestore = useCallback(
    async (staged: StagedBackupRestore, options?: CommitRestoreOptions) => {
      await vault.commitStagedRestore(staged, options)
      await loadUnlockedData()
      announce('Encrypted backup restored locally. Previous device pairings were not reactivated.')
    },
    [vault, loadUnlockedData, announce],
  )

  const diagnoseRecovery = useCallback(
    async (recoveryKeyInput?: string, hasBackupFile = false) =>
      vault.diagnoseRecovery({
        hasBackupFile,
        ...(recoveryKeyInput ? { recoveryKeyInput } : {}),
      }),
    [vault],
  )

  const updateReminderConfig = useCallback(
    async (patch: Partial<BackupReminderConfig>) => {
      await vault.updateBackupReminderConfig(patch)
      await loadUnlockedData()
      announce('Backup reminder settings saved.')
    },
    [vault, loadUnlockedData, announce],
  )

  const snoozeBackupReminder = useCallback(
    async (days: number) => {
      await vault.snoozeBackupReminder(days)
      await loadUnlockedData()
      announce(`Backup reminder snoozed for ${days} days.`)
    },
    [vault, loadUnlockedData, announce],
  )

  const updateInactivityTimeout = useCallback(
    async (ms: number) => {
      await vault.updateInactivityTimeout(ms)
      await loadUnlockedData()
      announce('Auto-lock inactivity timeout updated.')
    },
    [vault, loadUnlockedData, announce],
  )

  const openPlanningSession = useCallback(
    (month?: string) => openPlanning(vault, month ?? activeMonthRef.current),
    [vault],
  )

  const openStatementReview = useCallback(() => openReview(vault), [vault])
  const openVaultReplica = useCallback(() => openReplica(vault), [vault])

  const activePlan = planView?.current?.plan ?? null
  const activeProfile = planView?.current?.profile ?? null

  const coverage = useMemo(() => {
    if (!ledger) return null
    return evaluateAccountCoverage(
      ledger,
      activePlan,
      activeMonth,
      uiPrefs,
      clock.nowMs(),
      activeProfile,
      planView?.reassess ?? false,
    )
  }, [ledger, activePlan, activeMonth, uiPrefs, clock, activeProfile, planView?.reassess])

  const cashFlow = useMemo(() => {
    if (!ledger) return null
    return cashFlowBreakdown(ledger, activeMonth)
  }, [ledger, activeMonth])

  const value: AppContextValue = {
    ready,
    initialized,
    unlocked,
    offline,
    activeRoute,
    setActiveRoute,
    activeMonth,
    setActiveMonth,
    ledger,
    planView,
    activePlan,
    activeProfile,
    uiPrefs,
    coverage,
    cashFlow,
    reminderStatus,
    reminderConfig,
    biometricCap,
    biometricEnrolled,
    inactivityTimeoutMs,
    aiModelFiles,
    setAiModelFiles,
    pendingRecoveryKey,
    acknowledgeRecoveryKey,
    pendingImportAccount,
    setPendingImportAccount,
    notice,
    error,
    announce,
    clearNotice,
    reportError,
    clearError,
    refresh: () => loadUnlockedData(),
    setupVault,
    unlockPassphrase,
    unlockRecovery,
    unlockBiometric,
    enrollBiometric,
    lockVault,
    commitLedgerChanges,
    addStarterCategories,
    saveUiPrefs,
    exportBackup,
    stageRestore,
    commitRestore,
    diagnoseRecovery,
    updateReminderConfig,
    snoozeBackupReminder,
    updateInactivityTimeout,
    openPlanningSession,
    openStatementReview,
    openVaultReplica,
    vault,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
