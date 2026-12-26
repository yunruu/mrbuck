import type { BiometricCapability, BiometricPrfPort } from '../ports/biometric.ts'
import type { Clock, TimerHandle } from '../ports/clock.ts'
import type { Argon2idParams, CryptoEngine } from '../ports/crypto.ts'
import type { VaultStoragePort } from '../ports/storage.ts'
import {
  createEmptyCollectionCounts,
  decodeEncryptedBackup,
  derivePassphraseBackupKeyPair,
  deriveRecoveryBackupKeyPair,
  encodeEncryptedBackup,
} from './backup-format.ts'
import { diagnoseRecoveryState, type RecoveryGuidance } from './guidance.ts'
import { assertSafeKdfParams, calibrateArgon2id, type KdfPolicyOptions } from './kdf-policy.ts'
import { generateRecoveryKey, parseRecoveryKey } from './recovery-key.ts'
import {
  createDefaultBackupReminderConfig,
  evaluateBackupReminder,
  recordBackupCompleted,
  snoozeBackupReminder as applySnooze,
  validateBackupReminderConfig,
} from './reminders.ts'
import type {
  BackupOuterHeader,
  BackupPlaintextRecord,
  BackupReminderConfig,
  BackupReminderStatus,
  DecryptedRecord,
  DeviceLocalIdentity,
  EncryptedRecordEnvelope,
  PairedPeerTrust,
  PassphraseKeyWrapper,
  RecoveryKeyWrapper,
  RestoreCredential,
  RestorePreview,
  StagedBackupRestore,
  VaultCollection,
  VaultMetadata,
  VaultSecuritySettings,
  WebAuthnPrfKeyWrapper,
} from './types.ts'
import {
  DEFAULT_INACTIVITY_TIMEOUT_MS,
  MAX_INACTIVITY_TIMEOUT_MS,
  MIN_INACTIVITY_TIMEOUT_MS,
  VAULT_COLLECTIONS,
  VAULT_FORMAT_VERSION,
  VAULT_SCHEMA_VERSION,
  VaultError,
} from './types.ts'

const UTF8_ENCODER = new TextEncoder()
const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true })

const SECURITY_SETTINGS_RECORD_ID = 'vault-security-settings'
const PASSPHRASE_WRAP_INFO = 'mrbuck:passphrase-wrap:v1'
const WEBAUTHN_PRF_WRAP_INFO = 'mrbuck:webauthn-prf-wrap:v1'

const MIN_PASSPHRASE_LENGTH = 8
const COLLECTION_SET = new Set<string>(VAULT_COLLECTIONS)

export interface VaultServiceOptions {
  readonly crypto: CryptoEngine
  readonly storage: VaultStoragePort
  readonly clock: Clock
  readonly biometric?: BiometricPrfPort
  readonly kdfParamsOverride?: Argon2idParams
  readonly kdfPolicy?: KdfPolicyOptions
}

export interface VaultSetupInput {
  readonly passphrase: string
  readonly inactivityTimeoutMs?: number
  readonly backupReminder?: Partial<BackupReminderConfig>
  readonly rpId?: string
  readonly enableBiometricIfSupported?: boolean
}

export interface VaultSetupResult {
  readonly vaultId: string
  readonly deviceId: string
  readonly recoveryKey: string
  readonly kdfParams: Argon2idParams
  readonly biometricEnrolled: boolean
  readonly biometricReason: string
}

export interface CommitRestoreOptions {
  readonly newPassphrase?: string
  readonly kdfParamsOverride?: Argon2idParams
}

export interface CommitRestoreResult {
  readonly vaultId: string
  readonly deviceId: string
  readonly restoredTotalRecords: number
  readonly activePairingIdentities: 0
}

function buildWrapperAad(
  vaultId: string,
  kind: 'passphrase' | 'recovery' | 'webauthn-prf',
  wrapperId: string,
): Uint8Array {
  return UTF8_ENCODER.encode(`mrbuck:wrap:v1|${vaultId}|${kind}|${wrapperId}`)
}

function buildRecordAad(
  vaultId: string,
  collection: VaultCollection,
  recordId: string,
  schemaVersion: number,
  recordVersion: number,
): Uint8Array {
  return UTF8_ENCODER.encode(
    `mrbuck:rec:v1|${vaultId}|${collection}|${recordId}|${schemaVersion}|${recordVersion}`,
  )
}

function assertValidPassphrase(passphrase: string): void {
  if (typeof passphrase !== 'string' || passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new VaultError(
      'INVALID_PASSPHRASE',
      `Passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters long.`,
    )
  }
}

function assertValidInactivityTimeout(timeoutMs: number): void {
  if (
    !Number.isInteger(timeoutMs) ||
    timeoutMs < MIN_INACTIVITY_TIMEOUT_MS ||
    timeoutMs > MAX_INACTIVITY_TIMEOUT_MS
  ) {
    throw new VaultError(
      'INVALID_SETTINGS',
      `Inactivity timeout must be between ${MIN_INACTIVITY_TIMEOUT_MS} ms and ${MAX_INACTIVITY_TIMEOUT_MS} ms.`,
    )
  }
}

function assertValidRecordId(id: string): void {
  if (typeof id !== 'string' || id.trim().length === 0 || id.length > 128) {
    throw new VaultError('INVALID_RECORD', 'Record ID must be a non-empty string up to 128 chars.')
  }
}

export class VaultService {
  private readonly crypto: CryptoEngine
  private readonly storage: VaultStoragePort
  private readonly clock: Clock
  private readonly biometric: BiometricPrfPort | undefined
  private readonly kdfParamsOverride: Argon2idParams | undefined
  private readonly kdfPolicy: KdfPolicyOptions | undefined

  private unlockedVek: Uint8Array | null = null
  private activeMeta: VaultMetadata | null = null
  private inactivityTimer: TimerHandle | null = null
  private decryptedProjectionCache = new Map<string, DecryptedRecord>()
  private lockListeners = new Set<() => void>()

  constructor(options: VaultServiceOptions) {
    this.crypto = options.crypto
    this.storage = options.storage
    this.clock = options.clock
    this.biometric = options.biometric
    this.kdfParamsOverride = options.kdfParamsOverride
    this.kdfPolicy = options.kdfPolicy
  }

  async init(): Promise<void> {
    await this.crypto.init()
  }

  isUnlocked(): boolean {
    return this.unlockedVek !== null && this.activeMeta !== null
  }

  async isInitialized(): Promise<boolean> {
    const meta = await this.storage.getVaultMeta()
    return meta !== null
  }

  getActiveVaultId(): string | null {
    return this.activeMeta?.vaultId ?? null
  }

  getDecryptedProjectionCacheSize(): number {
    return this.decryptedProjectionCache.size
  }

  onLock(listener: () => void): () => void {
    this.lockListeners.add(listener)
    return () => {
      this.lockListeners.delete(listener)
    }
  }

  /**
   * Resets the inactivity auto-lock countdown while unlocked.
   */
  touch(): void {
    if (!this.isUnlocked() || !this.activeMeta) return
    this.armInactivityTimer(this.activeMeta.inactivityTimeoutMs)
  }

  /**
   * Immediately locks the vault: zeroises the in-memory VEK, clears all decrypted projections,
   * cancels the inactivity timer, and invokes registered cleanup callbacks (e.g., workers).
   */
  lock(): void {
    if (this.inactivityTimer !== null) {
      this.clock.clearTimeout(this.inactivityTimer)
      this.inactivityTimer = null
    }
    if (this.unlockedVek !== null) {
      this.crypto.memzero(this.unlockedVek)
      this.unlockedVek = null
    }
    this.activeMeta = null
    this.decryptedProjectionCache.clear()
    for (const listener of this.lockListeners) {
      try {
        listener()
      } catch {
        // Ensure every cleanup hook runs even if one throws
      }
    }
  }

  async dispose(): Promise<void> {
    this.lock()
    await this.storage.close()
  }

  private armInactivityTimer(timeoutMs: number): void {
    if (this.inactivityTimer !== null) {
      this.clock.clearTimeout(this.inactivityTimer)
      this.inactivityTimer = null
    }
    this.inactivityTimer = this.clock.setTimeout(() => {
      this.lock()
    }, timeoutMs)
  }

  private requireUnlocked(): { readonly vek: Uint8Array; readonly meta: VaultMetadata } {
    if (this.unlockedVek === null || this.activeMeta === null) {
      throw new VaultError('VAULT_LOCKED', 'Vault is locked. Unlock before accessing records.')
    }
    this.touch()
    return { vek: this.unlockedVek, meta: this.activeMeta }
  }

  // A lock can clear the original key while storage is awaiting I/O.
  // A later unlock starts a different session even for the same vault.
  private assertSession(vek: Uint8Array): void {
    if (this.unlockedVek !== vek) {
      throw new VaultError('VAULT_LOCKED', 'Vault session ended. Unlock and reload records.')
    }
  }

  private resolveKdfParams(override?: Argon2idParams): Argon2idParams {
    const candidate = override ?? this.kdfParamsOverride
    if (candidate) {
      assertSafeKdfParams(candidate, this.kdfPolicy)
      return candidate
    }
    return calibrateArgon2id(this.crypto).params
  }

  private createFreshDeviceLocalIdentity(vaultId: string, vek: Uint8Array): DeviceLocalIdentity {
    const deviceId = this.crypto.randomUuid()
    const seed = this.crypto.randomBytes(32)
    const kp = this.crypto.deriveX25519KeyPair(seed)
    const nonce = this.crypto.randomBytes(24)
    const aad = UTF8_ENCODER.encode(`mrbuck:device-local:v1|${vaultId}|${deviceId}`)
    try {
      const encryptedSeed = this.crypto.aeadEncrypt(seed, aad, nonce, vek)
      return {
        deviceId,
        createdAt: this.clock.nowIso(),
        localIdentityPublicKeyB64: this.crypto.toBase64(kp.publicKey),
        encryptedIdentitySeedNonceB64: this.crypto.toBase64(nonce),
        encryptedIdentitySeedCiphertextB64: this.crypto.toBase64(encryptedSeed),
        pairedPeers: [],
      }
    } finally {
      this.crypto.memzero(seed)
      this.crypto.memzero(kp.privateKey)
    }
  }

  private buildPassphraseArtifacts(
    vaultId: string,
    passphrase: string,
    vek: Uint8Array,
    kdf: Argon2idParams,
    createdAt: string,
  ): {
    readonly wrapper: PassphraseKeyWrapper
    readonly backupPassphrasePublicKeyB64: string
    readonly backupPassphraseSaltB64: string
  } {
    assertSafeKdfParams(kdf, this.kdfPolicy)
    const salt = this.crypto.randomBytes(16)
    const passphraseSeed = this.crypto.deriveArgon2id(passphrase, salt, 32, kdf)
    const wrapKey = this.crypto.deriveSubkey(passphraseSeed, salt, PASSPHRASE_WRAP_INFO, 32)
    const backupKeyPair = derivePassphraseBackupKeyPair(this.crypto, passphraseSeed, salt)

    try {
      const wrapperId = this.crypto.randomUuid()
      const nonce = this.crypto.randomBytes(24)
      const wrapped = this.crypto.aeadEncrypt(
        vek,
        buildWrapperAad(vaultId, 'passphrase', wrapperId),
        nonce,
        wrapKey,
      )
      return {
        wrapper: {
          id: wrapperId,
          kind: 'passphrase',
          kdf,
          saltB64: this.crypto.toBase64(salt),
          nonceB64: this.crypto.toBase64(nonce),
          wrappedKeyB64: this.crypto.toBase64(wrapped),
          createdAt,
        },
        backupPassphrasePublicKeyB64: this.crypto.toBase64(backupKeyPair.publicKey),
        backupPassphraseSaltB64: this.crypto.toBase64(salt),
      }
    } finally {
      this.crypto.memzero(passphraseSeed)
      this.crypto.memzero(wrapKey)
      this.crypto.memzero(backupKeyPair.privateKey)
    }
  }

  private buildRecoveryWrapperForPublicKey(
    vaultId: string,
    backupRecoveryPublicKeyB64: string,
    vek: Uint8Array,
    createdAt: string,
  ): RecoveryKeyWrapper {
    const wrapperId = this.crypto.randomUuid()
    const recipientPk = this.crypto.fromBase64(backupRecoveryPublicKeyB64)
    const sealed = this.crypto.sealWithAad(
      vek,
      recipientPk,
      buildWrapperAad(vaultId, 'recovery', wrapperId),
    )
    return {
      id: wrapperId,
      kind: 'recovery',
      ephemeralPublicKeyB64: this.crypto.toBase64(sealed.ephemeralPublicKey),
      nonceB64: this.crypto.toBase64(sealed.nonce),
      wrappedKeyB64: this.crypto.toBase64(sealed.ciphertext),
      createdAt,
    }
  }

  private buildRecoveryArtifacts(
    vaultId: string,
    recoveryKeyBytes: Uint8Array,
    vek: Uint8Array,
    createdAt: string,
  ): {
    readonly wrapper: RecoveryKeyWrapper
    readonly backupRecoveryPublicKeyB64: string
  } {
    const backupKeyPair = deriveRecoveryBackupKeyPair(this.crypto, recoveryKeyBytes, vaultId)
    try {
      const backupRecoveryPublicKeyB64 = this.crypto.toBase64(backupKeyPair.publicKey)
      const wrapper = this.buildRecoveryWrapperForPublicKey(
        vaultId,
        backupRecoveryPublicKeyB64,
        vek,
        createdAt,
      )
      return {
        wrapper,
        backupRecoveryPublicKeyB64,
      }
    } finally {
      this.crypto.memzero(backupKeyPair.privateKey)
    }
  }

  private encryptRecordEnvelope(
    vek: Uint8Array,
    vaultId: string,
    record: BackupPlaintextRecord,
  ): EncryptedRecordEnvelope {
    if (!COLLECTION_SET.has(record.collection)) {
      throw new VaultError('INVALID_RECORD', `Unsupported collection: ${String(record.collection)}`)
    }
    assertValidRecordId(record.id)
    const nonce = this.crypto.randomBytes(24)
    const plaintext = UTF8_ENCODER.encode(JSON.stringify(record.payload))
    try {
      const ciphertext = this.crypto.aeadEncrypt(
        plaintext,
        buildRecordAad(
          vaultId,
          record.collection,
          record.id,
          record.schemaVersion,
          record.recordVersion,
        ),
        nonce,
        vek,
      )
      return {
        collection: record.collection,
        id: record.id,
        schemaVersion: record.schemaVersion,
        recordVersion: record.recordVersion,
        updatedAt: record.updatedAt,
        nonce,
        ciphertext,
      }
    } finally {
      this.crypto.memzero(plaintext)
    }
  }

  private decryptRecordEnvelope<TPayload = Record<string, unknown>>(
    vek: Uint8Array,
    vaultId: string,
    envelope: EncryptedRecordEnvelope,
  ): DecryptedRecord<TPayload> {
    const plaintext = this.crypto.aeadDecrypt(
      envelope.ciphertext,
      buildRecordAad(
        vaultId,
        envelope.collection,
        envelope.id,
        envelope.schemaVersion,
        envelope.recordVersion,
      ),
      envelope.nonce,
      vek,
    )
    try {
      const payload = JSON.parse(UTF8_DECODER.decode(plaintext)) as TPayload
      return {
        collection: envelope.collection,
        id: envelope.id,
        schemaVersion: envelope.schemaVersion,
        recordVersion: envelope.recordVersion,
        updatedAt: envelope.updatedAt,
        payload,
      }
    } catch (error) {
      throw new VaultError('STORAGE_CORRUPT', 'Encrypted record payload failed JSON parsing.', {
        cause: error,
      })
    } finally {
      this.crypto.memzero(plaintext)
    }
  }

  /**
   * Mandatory local security setup (`SEC-01`).
   * Generates a random 32-byte VEK, wraps it independently with passphrase (Argon2id)
   * and recovery key, encrypts initial security settings, creates local device identity,
   * and optionally enrolls WebAuthn PRF if requested and supported.
   */
  async setupVault(input: VaultSetupInput): Promise<VaultSetupResult> {
    await this.init()
    const existing = await this.storage.getVaultMeta()
    if (existing !== null) {
      throw new VaultError(
        'VAULT_ALREADY_INITIALIZED',
        'A local encrypted vault already exists on this device.',
      )
    }

    assertValidPassphrase(input.passphrase)
    const inactivityTimeoutMs = input.inactivityTimeoutMs ?? DEFAULT_INACTIVITY_TIMEOUT_MS
    assertValidInactivityTimeout(inactivityTimeoutMs)

    const reminderConfig = validateBackupReminderConfig({
      ...createDefaultBackupReminderConfig(),
      ...input.backupReminder,
    })

    const kdfParams = this.resolveKdfParams()
    const vaultId = this.crypto.randomUuid()
    const nowIso = this.clock.nowIso()
    const vek = this.crypto.randomBytes(32)
    const recovery = generateRecoveryKey(this.crypto)

    try {
      const passphraseArtifacts = this.buildPassphraseArtifacts(
        vaultId,
        input.passphrase,
        vek,
        kdfParams,
        nowIso,
      )
      const recoveryArtifacts = this.buildRecoveryArtifacts(
        vaultId,
        recovery.bytes,
        vek,
        nowIso,
      )

      const meta: VaultMetadata = {
        formatVersion: VAULT_FORMAT_VERSION,
        schemaVersion: VAULT_SCHEMA_VERSION,
        vaultId,
        createdAt: nowIso,
        updatedAt: nowIso,
        inactivityTimeoutMs,
        backupPassphrasePublicKeyB64: passphraseArtifacts.backupPassphrasePublicKeyB64,
        backupPassphraseKdf: kdfParams,
        backupPassphraseSaltB64: passphraseArtifacts.backupPassphraseSaltB64,
        backupRecoveryPublicKeyB64: recoveryArtifacts.backupRecoveryPublicKeyB64,
        wrappers: {
          passphrase: passphraseArtifacts.wrapper,
          recovery: recoveryArtifacts.wrapper,
        },
      }

      const settingsPayload: VaultSecuritySettings = {
        inactivityTimeoutMs,
        backupReminder: reminderConfig,
      }
      const settingsEnvelope = this.encryptRecordEnvelope(vek, vaultId, {
        collection: 'settings',
        id: SECURITY_SETTINGS_RECORD_ID,
        schemaVersion: VAULT_SCHEMA_VERSION,
        recordVersion: 1,
        updatedAt: nowIso,
        payload: settingsPayload as unknown as Record<string, unknown>,
      })

      const deviceLocal = this.createFreshDeviceLocalIdentity(vaultId, vek)

      await this.storage.replaceVaultAtomic({
        meta,
        records: [settingsEnvelope],
        deviceLocal,
      })

      this.unlockedVek = new Uint8Array(vek)
      this.activeMeta = meta
      this.armInactivityTimer(inactivityTimeoutMs)

      let biometricEnrolled = false
      let biometricReason = 'Biometric unlock not requested.'

      if (input.enableBiometricIfSupported) {
        const cap = await this.getBiometricCapability()
        if (cap.available && cap.prfSupported) {
          try {
            await this.enrollBiometricUnlock(input.rpId ?? 'localhost')
            biometricEnrolled = true
            biometricReason = 'Biometric unlock (WebAuthn PRF) enrolled.'
          } catch (error) {
            biometricReason =
              error instanceof Error
                ? `Biometric enrollment skipped (${error.message}); passphrase unlock remains active.`
                : 'Biometric enrollment skipped; passphrase unlock remains active.'
          }
        } else {
          biometricReason = `${cap.reason} Passphrase unlock remains active.`
        }
      }

      return {
        vaultId,
        deviceId: deviceLocal.deviceId,
        recoveryKey: recovery.formatted,
        kdfParams,
        biometricEnrolled,
        biometricReason,
      }
    } finally {
      this.crypto.memzero(vek)
      this.crypto.memzero(recovery.bytes)
    }
  }

  async unlockWithPassphrase(passphrase: string): Promise<void> {
    await this.init()
    const meta = await this.storage.getVaultMeta()
    if (!meta) {
      throw new VaultError('VAULT_NOT_INITIALIZED', 'No local vault exists on this device.')
    }

    const wrapper = meta.wrappers.passphrase
    assertSafeKdfParams(wrapper.kdf, this.kdfPolicy)
    const salt = this.crypto.fromBase64(wrapper.saltB64)
    const passphraseSeed = this.crypto.deriveArgon2id(passphrase, salt, 32, wrapper.kdf)
    const wrapKey = this.crypto.deriveSubkey(passphraseSeed, salt, PASSPHRASE_WRAP_INFO, 32)
    this.crypto.memzero(passphraseSeed)

    try {
      const vek = this.crypto.aeadDecrypt(
        this.crypto.fromBase64(wrapper.wrappedKeyB64),
        buildWrapperAad(meta.vaultId, 'passphrase', wrapper.id),
        this.crypto.fromBase64(wrapper.nonceB64),
        wrapKey,
      )
      this.activateUnlockedSession(vek, meta)
    } catch (error) {
      if (error instanceof VaultError && error.code === 'INVALID_CREDENTIALS') {
        throw new VaultError('INVALID_CREDENTIALS', 'Incorrect passphrase.')
      }
      throw error
    } finally {
      this.crypto.memzero(wrapKey)
    }
  }

  async unlockWithRecoveryKey(recoveryKeyInput: string): Promise<void> {
    await this.init()
    const meta = await this.storage.getVaultMeta()
    if (!meta) {
      const guidance = diagnoseRecoveryState(this.crypto, {
        hasLocalVault: false,
        hasBackupFile: false,
        recoveryKeyInput,
      })
      throw new VaultError(
        guidance.status === 'INVALID_RECOVERY_KEY'
          ? 'INVALID_RECOVERY_KEY'
          : 'RECOVERY_NO_SURVIVING_COPY',
        guidance.explanation,
      )
    }

    const recoveryBytes = parseRecoveryKey(this.crypto, recoveryKeyInput)
    const wrapper = meta.wrappers.recovery
    const kp = deriveRecoveryBackupKeyPair(this.crypto, recoveryBytes, meta.vaultId)
    this.crypto.memzero(recoveryBytes)

    try {
      const vek = this.crypto.unsealWithAad(
        {
          ephemeralPublicKey: this.crypto.fromBase64(wrapper.ephemeralPublicKeyB64),
          nonce: this.crypto.fromBase64(wrapper.nonceB64),
          ciphertext: this.crypto.fromBase64(wrapper.wrappedKeyB64),
        },
        kp,
        buildWrapperAad(meta.vaultId, 'recovery', wrapper.id),
      )
      this.activateUnlockedSession(vek, meta)
    } catch (error) {
      if (error instanceof VaultError && error.code === 'INVALID_CREDENTIALS') {
        throw new VaultError('INVALID_CREDENTIALS', 'Recovery key does not match this local vault.')
      }
      throw error
    } finally {
      this.crypto.memzero(kp.privateKey)
    }
  }

  async getBiometricCapability(): Promise<BiometricCapability> {
    if (!this.biometric) {
      return {
        available: false,
        prfSupported: false,
        reason: 'No WebAuthn biometric adapter configured on this runtime.',
      }
    }
    return this.biometric.detectCapability()
  }

  async hasBiometricWrapper(): Promise<boolean> {
    const meta = await this.storage.getVaultMeta()
    return meta?.wrappers.webauthnPrf !== undefined
  }

  async enrollBiometricUnlock(rpId: string): Promise<WebAuthnPrfKeyWrapper> {
    const { vek, meta } = this.requireUnlocked()
    if (!this.biometric) {
      throw new VaultError(
        'BIOMETRIC_UNAVAILABLE',
        'Biometric unlock is unavailable on this runtime. Use your passphrase instead.',
      )
    }
    const capability = await this.biometric.detectCapability()
    if (!capability.available || !capability.prfSupported) {
      throw new VaultError(
        'BIOMETRIC_UNAVAILABLE',
        `Biometric PRF unlock is unavailable (${capability.reason}). Use your passphrase instead.`,
      )
    }

    const prfSalt = this.crypto.randomBytes(32)
    const userId = this.crypto.randomBytes(16)
    const enrolled = await this.biometric.enrollPrf({
      rpId,
      rpName: 'MrBuck',
      userId,
      userDisplayName: 'MrBuck Local Vault',
      prfSalt,
    })

    if (enrolled.prfOutput.length < 32) {
      this.crypto.memzero(enrolled.prfOutput)
      throw new VaultError(
        'BIOMETRIC_FAILED',
        'Authenticator did not return a valid 32-byte PRF secret.',
      )
    }

    const hkdfSalt = this.crypto.randomBytes(32)
    const wrapKey = this.crypto.deriveSubkey(
      enrolled.prfOutput,
      hkdfSalt,
      WEBAUTHN_PRF_WRAP_INFO,
      32,
    )
    this.crypto.memzero(enrolled.prfOutput)

    try {
      const wrapperId = this.crypto.randomUuid()
      const nonce = this.crypto.randomBytes(24)
      const nowIso = this.clock.nowIso()
      const wrapped = this.crypto.aeadEncrypt(
        vek,
        buildWrapperAad(meta.vaultId, 'webauthn-prf', wrapperId),
        nonce,
        wrapKey,
      )
      const prfWrapper: WebAuthnPrfKeyWrapper = {
        id: wrapperId,
        kind: 'webauthn-prf',
        rpId,
        credentialIdB64: this.crypto.toBase64(enrolled.credentialId),
        prfSaltB64: this.crypto.toBase64(prfSalt),
        hkdfSaltB64: this.crypto.toBase64(hkdfSalt),
        nonceB64: this.crypto.toBase64(nonce),
        wrappedKeyB64: this.crypto.toBase64(wrapped),
        createdAt: nowIso,
      }

      const updatedMeta: VaultMetadata = {
        ...meta,
        updatedAt: nowIso,
        wrappers: {
          ...meta.wrappers,
          webauthnPrf: prfWrapper,
        },
      }
      await this.storage.saveVaultMeta(updatedMeta)
      this.activeMeta = updatedMeta
      return prfWrapper
    } finally {
      this.crypto.memzero(wrapKey)
    }
  }

  async unlockWithBiometric(): Promise<void> {
    await this.init()
    const meta = await this.storage.getVaultMeta()
    if (!meta) {
      throw new VaultError('VAULT_NOT_INITIALIZED', 'No local vault exists on this device.')
    }
    const wrapper = meta.wrappers.webauthnPrf
    if (!wrapper) {
      throw new VaultError(
        'BIOMETRIC_UNAVAILABLE',
        'Biometric unlock is not set up for this vault. Unlock with your passphrase.',
      )
    }
    if (!this.biometric) {
      throw new VaultError(
        'BIOMETRIC_UNAVAILABLE',
        'Biometric unlock is unavailable on this runtime. Unlock with your passphrase.',
      )
    }

    const prfOutput = await this.biometric.evaluatePrf({
      rpId: wrapper.rpId,
      credentialId: this.crypto.fromBase64(wrapper.credentialIdB64),
      prfSalt: this.crypto.fromBase64(wrapper.prfSaltB64),
    })

    if (prfOutput.length < 32) {
      this.crypto.memzero(prfOutput)
      throw new VaultError(
        'BIOMETRIC_FAILED',
        'Authenticator did not return PRF output. Unlock with your passphrase instead.',
      )
    }

    const hkdfSalt = this.crypto.fromBase64(wrapper.hkdfSaltB64)
    const wrapKey = this.crypto.deriveSubkey(prfOutput, hkdfSalt, WEBAUTHN_PRF_WRAP_INFO, 32)
    this.crypto.memzero(prfOutput)

    try {
      const vek = this.crypto.aeadDecrypt(
        this.crypto.fromBase64(wrapper.wrappedKeyB64),
        buildWrapperAad(meta.vaultId, 'webauthn-prf', wrapper.id),
        this.crypto.fromBase64(wrapper.nonceB64),
        wrapKey,
      )
      this.activateUnlockedSession(vek, meta)
    } catch (error) {
      throw new VaultError(
        'BIOMETRIC_FAILED',
        'Biometric key unwrap failed. Unlock with your passphrase instead.',
        { cause: error },
      )
    } finally {
      this.crypto.memzero(wrapKey)
    }
  }

  async removeBiometricUnlock(): Promise<void> {
    const { meta } = this.requireUnlocked()
    const { webauthnPrf: _removed, ...restWrappers } = meta.wrappers
    const updatedMeta: VaultMetadata = {
      ...meta,
      updatedAt: this.clock.nowIso(),
      wrappers: restWrappers,
    }
    await this.storage.saveVaultMeta(updatedMeta)
    this.activeMeta = updatedMeta
  }

  async changePassphrase(newPassphrase: string): Promise<void> {
    const { vek, meta } = this.requireUnlocked()
    assertValidPassphrase(newPassphrase)
    const kdfParams = this.resolveKdfParams()
    const nowIso = this.clock.nowIso()
    const passphraseArtifacts = this.buildPassphraseArtifacts(
      meta.vaultId,
      newPassphrase,
      vek,
      kdfParams,
      nowIso,
    )
    const updatedMeta: VaultMetadata = {
      ...meta,
      updatedAt: nowIso,
      backupPassphrasePublicKeyB64: passphraseArtifacts.backupPassphrasePublicKeyB64,
      backupPassphraseKdf: kdfParams,
      backupPassphraseSaltB64: passphraseArtifacts.backupPassphraseSaltB64,
      wrappers: {
        ...meta.wrappers,
        passphrase: passphraseArtifacts.wrapper,
      },
    }
    await this.storage.saveVaultMeta(updatedMeta)
    this.activeMeta = updatedMeta
  }

  private activateUnlockedSession(vek: Uint8Array, meta: VaultMetadata): void {
    // A restored or re-unlocked vault invalidates every prior review session.
    if (this.unlockedVek !== null) this.lock()
    this.unlockedVek = vek
    this.activeMeta = meta
    this.decryptedProjectionCache.clear()
    this.armInactivityTimer(meta.inactivityTimeoutMs)
  }

  async putRecord<TPayload extends Record<string, unknown>>(
    collection: VaultCollection,
    id: string,
    payload: TPayload,
  ): Promise<DecryptedRecord<TPayload>> {
    const [saved] = await this.putRecordsBatch([{ collection, id, payload }])
    if (!saved) {
      throw new VaultError('STORAGE_CORRUPT', 'Expected saved record result.')
    }
    return saved as DecryptedRecord<TPayload>
  }

  async putRecordsBatch(
    items: readonly {
      readonly collection: VaultCollection
      readonly id: string
      readonly payload: Record<string, unknown>
    }[],
  ): Promise<readonly DecryptedRecord[]> {
    const { vek, meta } = this.requireUnlocked()
    if (items.length === 0) return []

    const nowIso = this.clock.nowIso()
    const envelopes: EncryptedRecordEnvelope[] = []
    const decrypted: DecryptedRecord[] = []

    const existingList = await this.storage.listRecords()
    this.assertSession(vek)
    const existingVersions = new Map<string, number>()
    for (const env of existingList) {
      existingVersions.set(`${env.collection}:${env.id}`, env.recordVersion)
    }

    for (const item of items) {
      if (!COLLECTION_SET.has(item.collection)) {
        throw new VaultError('INVALID_RECORD', `Unsupported collection: ${String(item.collection)}`)
      }
      assertValidRecordId(item.id)
      const key = `${item.collection}:${item.id}`
      const nextVersion = (existingVersions.get(key) ?? 0) + 1
      existingVersions.set(key, nextVersion)

      const record: BackupPlaintextRecord = {
        collection: item.collection,
        id: item.id,
        schemaVersion: meta.schemaVersion,
        recordVersion: nextVersion,
        updatedAt: nowIso,
        payload: structuredClone(item.payload),
      }
      envelopes.push(this.encryptRecordEnvelope(vek, meta.vaultId, record))
      decrypted.push(record)
    }

    const updatedMeta: VaultMetadata = { ...meta, updatedAt: nowIso }
    await this.storage.putRecordsAtomic(envelopes, updatedMeta)
    this.assertSession(vek)
    this.activeMeta = updatedMeta

    for (const rec of decrypted) {
      this.decryptedProjectionCache.set(`${rec.collection}:${rec.id}`, rec)
    }
    return decrypted
  }

  async getRecord<TPayload = Record<string, unknown>>(
    collection: VaultCollection,
    id: string,
  ): Promise<DecryptedRecord<TPayload> | null> {
    const { vek, meta } = this.requireUnlocked()
    const env = await this.storage.getRecord(collection, id)
    this.assertSession(vek)
    if (!env) return null
    const rec = this.decryptRecordEnvelope<TPayload>(vek, meta.vaultId, env)
    this.decryptedProjectionCache.set(`${collection}:${id}`, rec as DecryptedRecord)
    return rec
  }

  async listRecords<TPayload = Record<string, unknown>>(
    collection?: VaultCollection,
  ): Promise<readonly DecryptedRecord<TPayload>[]> {
    const { vek, meta } = this.requireUnlocked()
    const envelopes = await this.storage.listRecords(collection)
    this.assertSession(vek)
    const result: DecryptedRecord<TPayload>[] = []
    for (const env of envelopes) {
      const rec = this.decryptRecordEnvelope<TPayload>(vek, meta.vaultId, env)
      this.decryptedProjectionCache.set(`${env.collection}:${env.id}`, rec as DecryptedRecord)
      result.push(rec)
    }
    return result
  }

  async deleteRecord(collection: VaultCollection, id: string): Promise<void> {
    const { meta } = this.requireUnlocked()
    const updatedMeta: VaultMetadata = { ...meta, updatedAt: this.clock.nowIso() }
    await this.storage.deleteRecordAtomic(collection, id, updatedMeta)
    this.activeMeta = updatedMeta
    this.decryptedProjectionCache.delete(`${collection}:${id}`)
  }

  async getSecuritySettings(): Promise<VaultSecuritySettings> {
    const { meta } = this.requireUnlocked()
    const record = await this.getRecord<VaultSecuritySettings>(
      'settings',
      SECURITY_SETTINGS_RECORD_ID,
    )
    if (!record) {
      return {
        inactivityTimeoutMs: meta.inactivityTimeoutMs,
        backupReminder: createDefaultBackupReminderConfig(),
      }
    }
    return record.payload
  }

  async updateBackupReminderConfig(
    patch: Partial<BackupReminderConfig>,
  ): Promise<BackupReminderConfig> {
    const current = await this.getSecuritySettings()
    const nextConfig = validateBackupReminderConfig({
      ...current.backupReminder,
      ...patch,
    })
    const nextSettings: VaultSecuritySettings = {
      ...current,
      backupReminder: nextConfig,
    }
    await this.putRecord(
      'settings',
      SECURITY_SETTINGS_RECORD_ID,
      nextSettings as unknown as Record<string, unknown>,
    )
    return nextConfig
  }

  async snoozeBackupReminder(snoozeDays: number): Promise<BackupReminderConfig> {
    const current = await this.getSecuritySettings()
    const snoozed = applySnooze(current.backupReminder, this.clock.nowMs(), snoozeDays)
    return this.updateBackupReminderConfig(snoozed)
  }

  async getBackupReminderStatus(): Promise<BackupReminderStatus> {
    const settings = await this.getSecuritySettings()
    return evaluateBackupReminder(settings.backupReminder, this.clock.nowMs())
  }

  async updateInactivityTimeout(timeoutMs: number): Promise<void> {
    const { vek, meta } = this.requireUnlocked()
    assertValidInactivityTimeout(timeoutMs)
    const current = await this.getSecuritySettings()
    const existingSettingsEnv = await this.storage.getRecord('settings', SECURITY_SETTINGS_RECORD_ID)
    const nextVersion = (existingSettingsEnv?.recordVersion ?? 0) + 1
    const nowIso = this.clock.nowIso()
    const nextSettings: VaultSecuritySettings = {
      ...current,
      inactivityTimeoutMs: timeoutMs,
    }
    const settingsRecord: BackupPlaintextRecord = {
      collection: 'settings',
      id: SECURITY_SETTINGS_RECORD_ID,
      schemaVersion: meta.schemaVersion,
      recordVersion: nextVersion,
      updatedAt: nowIso,
      payload: nextSettings as unknown as Record<string, unknown>,
    }
    const settingsEnvelope = this.encryptRecordEnvelope(vek, meta.vaultId, settingsRecord)
    const updatedMeta: VaultMetadata = {
      ...meta,
      inactivityTimeoutMs: timeoutMs,
      updatedAt: nowIso,
    }
    // Single atomic transaction updates both encrypted settings record and vaultMeta together
    await this.storage.putRecordsAtomic([settingsEnvelope], updatedMeta)
    this.activeMeta = updatedMeta
    this.decryptedProjectionCache.set(`settings:${SECURITY_SETTINGS_RECORD_ID}`, settingsRecord)
    this.armInactivityTimer(timeoutMs)
  }

  /** Session-scoped key material. Pairing state stays outside backup records. */
  async openDeviceSession() {
    const {vek,meta}=this.requireUnlocked()
    const device=await this.storage.getDeviceLocal()
    this.assertSession(vek)
    if(!device) throw new Error('Missing device credentials')
    const c=this.crypto
    const aad=(purpose:string)=>UTF8_ENCODER.encode(`mrbuck:${purpose}:v1|${meta.vaultId}|${device.deviceId}`)
    const seed=c.aeadDecrypt(c.fromBase64(device.encryptedIdentitySeedCiphertextB64),
      aad('device-local'),c.fromBase64(device.encryptedIdentitySeedNonceB64),vek)
    const keys=c.deriveX25519KeyPair(seed)
    c.memzero(seed)
    const pinned=device.replication
    const assertOpen=()=>this.assertSession(vek)
    const save=async (state:string)=>{
      assertOpen()
      const nonce=c.randomBytes(24)
      const ciphertext=c.aeadEncrypt(UTF8_ENCODER.encode(state),aad('device-trust'),nonce,vek)
      await this.storage.saveDeviceLocal({...device,replication:{
        nonce:c.toBase64(nonce),ciphertext:c.toBase64(ciphertext),
      }})
      assertOpen()
    }
    try {
      if(c.toBase64(keys.publicKey)!==device.localIdentityPublicKeyB64) throw new Error('Device mismatch')
      const state=pinned ? UTF8_DECODER.decode(c.aeadDecrypt(c.fromBase64(pinned.ciphertext),
        aad('device-trust'),c.fromBase64(pinned.nonce),vek)) : null
      const unsubscribe=this.onLock(()=>{ c.memzero(keys.privateKey); unsubscribe() })
      return {keys,state,save,assertOpen}
    } catch(error){ c.memzero(keys.privateKey); throw error }
  }

  async getDeviceLocalIdentity(): Promise<DeviceLocalIdentity | null> {
    return this.storage.getDeviceLocal()
  }

  /**
   * Records a local paired peer trust entry in `deviceLocal` (separate from vault records).
   * Used in Phase 2 verification to prove backups never export or activate old pairing identities.
   */
  async addLocalPairedPeerTrust(peer: PairedPeerTrust): Promise<DeviceLocalIdentity> {
    const { vek, meta } = this.requireUnlocked()
    const existing =
      (await this.storage.getDeviceLocal()) ?? this.createFreshDeviceLocalIdentity(meta.vaultId, vek)
    const updated: DeviceLocalIdentity = {
      ...existing,
      pairedPeers: [...existing.pairedPeers, structuredClone(peer)],
    }
    await this.storage.saveDeviceLocal(updated)
    return updated
  }

  /**
   * Exports a versioned streaming encrypted backup (`SEC-02`).
   * Strictly excludes `deviceLocal` / pairing credentials and updates `lastBackupAt` on success.
   */
  async exportEncryptedBackup(options?: { readonly chunkSize?: number }): Promise<{
    readonly bytes: Uint8Array
    readonly header: BackupOuterHeader
    readonly totalRecords: number
  }> {
    const { vek, meta } = this.requireUnlocked()
    const nowIso = this.clock.nowIso()

    // Prepare updated settings with lastBackupAt in memory first so failed exports never mutate live state
    const currentSettings = await this.getSecuritySettings()
    this.assertSession(vek)
    const updatedReminder = recordBackupCompleted(currentSettings.backupReminder, nowIso)
    const nextSettings: VaultSecuritySettings = {
      ...currentSettings,
      backupReminder: updatedReminder,
    }

    const envelopes = await this.storage.listRecords()
    this.assertSession(vek)
    const plaintextRecords: BackupPlaintextRecord[] = []
    let nextSettingsRecord: BackupPlaintextRecord | null = null

    for (const env of envelopes) {
      const dec = this.decryptRecordEnvelope(vek, meta.vaultId, env)
      if (dec.collection === 'settings' && dec.id === SECURITY_SETTINGS_RECORD_ID) {
        nextSettingsRecord = {
          collection: 'settings',
          id: SECURITY_SETTINGS_RECORD_ID,
          schemaVersion: meta.schemaVersion,
          recordVersion: dec.recordVersion + 1,
          updatedAt: nowIso,
          payload: nextSettings as unknown as Record<string, unknown>,
        }
        plaintextRecords.push(nextSettingsRecord)
      } else {
        plaintextRecords.push({
          collection: dec.collection,
          id: dec.id,
          schemaVersion: dec.schemaVersion,
          recordVersion: dec.recordVersion,
          updatedAt: dec.updatedAt,
          payload: dec.payload,
        })
      }
    }

    if (!nextSettingsRecord) {
      nextSettingsRecord = {
        collection: 'settings',
        id: SECURITY_SETTINGS_RECORD_ID,
        schemaVersion: meta.schemaVersion,
        recordVersion: 1,
        updatedAt: nowIso,
        payload: nextSettings as unknown as Record<string, unknown>,
      }
      plaintextRecords.push(nextSettingsRecord)
    }

    const encoded = encodeEncryptedBackup(this.crypto, {
      vaultId: meta.vaultId,
      schemaVersion: meta.schemaVersion,
      createdAt: nowIso,
      inactivityTimeoutMs: meta.inactivityTimeoutMs,
      backupPassphrasePublicKeyB64: meta.backupPassphrasePublicKeyB64,
      backupPassphraseKdf: meta.backupPassphraseKdf,
      backupPassphraseSaltB64: meta.backupPassphraseSaltB64,
      backupRecoveryPublicKeyB64: meta.backupRecoveryPublicKeyB64,
      records: plaintextRecords,
      ...(options?.chunkSize !== undefined ? { chunkSize: options.chunkSize } : {}),
    })

    // Persist updated lastBackupAt only after backup encoding succeeds
    const settingsEnvelope = this.encryptRecordEnvelope(vek, meta.vaultId, nextSettingsRecord)
    const updatedMeta: VaultMetadata = { ...meta, updatedAt: nowIso }
    await this.storage.putRecordsAtomic([settingsEnvelope], updatedMeta)
    this.assertSession(vek)
    this.activeMeta = updatedMeta
    this.decryptedProjectionCache.set(`settings:${SECURITY_SETTINGS_RECORD_ID}`, nextSettingsRecord)

    return {
      bytes: encoded.bytes,
      header: encoded.header,
      totalRecords: encoded.manifest.totalRecords,
    }
  }

  /**
   * Phase 1 of restore (`SEC-02`): decrypts and verifies the encrypted backup completely in staging
   * without mutating any live vault data, returning a preview of what will change.
   */
  async stageBackupRestore(
    backupBytes: Uint8Array,
    credential: RestoreCredential,
  ): Promise<StagedBackupRestore> {
    await this.init()

    let recoveryKeyBytes: Uint8Array | undefined
    const decoded =
      credential.kind === 'passphrase'
        ? decodeEncryptedBackup(
            this.crypto,
            backupBytes,
            { kind: 'passphrase', passphrase: credential.passphrase },
            this.kdfPolicy,
          )
        : (() => {
            recoveryKeyBytes = parseRecoveryKey(this.crypto, credential.recoveryKey)
            try {
              return decodeEncryptedBackup(
                this.crypto,
                backupBytes,
                { kind: 'recovery-key', recoveryKeyBytes },
                this.kdfPolicy,
              )
            } catch (error) {
              this.crypto.memzero(recoveryKeyBytes)
              throw error
            }
          })()

    const existingMeta = await this.storage.getVaultMeta()
    const existingEnvelopes = existingMeta ? await this.storage.listRecords() : []
    const existingCounts = createEmptyCollectionCounts()
    for (const env of existingEnvelopes) {
      if (COLLECTION_SET.has(env.collection)) {
        existingCounts[env.collection] += 1
      }
    }

    const preview: RestorePreview = {
      backupId: decoded.header.backupId,
      backupVaultId: decoded.header.vaultId,
      exportedAt: decoded.payload.manifest.exportedAt,
      schemaVersion: decoded.payload.manifest.schemaVersion,
      incomingTotalRecords: decoded.payload.manifest.totalRecords,
      incomingCountsByCollection: decoded.payload.manifest.countsByCollection,
      existingVaultPresent: existingMeta !== null,
      existingVaultId: existingMeta?.vaultId ?? null,
      existingTotalRecords: existingEnvelopes.length,
      existingCountsByCollection: existingCounts,
      willReplaceExistingVault: existingMeta !== null,
      activePairingIdentitiesAfterRestore: 0,
      recoveryRoute: credential.kind,
    }

    return {
      preview,
      header: decoded.header,
      payload: decoded.payload,
      usedCredentialKind: credential.kind,
      ...(credential.kind === 'passphrase' ? { suppliedPassphrase: credential.passphrase } : {}),
      ...(recoveryKeyBytes ? { suppliedRecoveryKeyBytes: recoveryKeyBytes } : {}),
    }
  }

  /**
   * Discards a staged restore (for example when the user cancels at the preview step),
   * immediately scrubbing any transient recovery key bytes from memory.
   */
  discardStagedRestore(staged: StagedBackupRestore): void {
    if (staged.suppliedRecoveryKeyBytes) {
      this.crypto.memzero(staged.suppliedRecoveryKeyBytes)
    }
  }

  /**
   * Phase 2 of restore (`SEC-02`): atomically commits a verified staged restore into storage.
   * Mints a fresh local device identity with zero active pairing identities.
   * If storage fails (e.g., QuotaExceededError or interrupted write), the prior vault stays intact.
   */
  async commitStagedRestore(
    staged: StagedBackupRestore,
    options?: CommitRestoreOptions,
  ): Promise<CommitRestoreResult> {
    await this.init()
    assertValidInactivityTimeout(staged.payload.inactivityTimeoutMs)

    const passphraseToUse =
      options?.newPassphrase ??
      (staged.usedCredentialKind === 'passphrase' ? staged.suppliedPassphrase : undefined)

    if (!passphraseToUse) {
      throw new VaultError(
        'INVALID_PASSPHRASE',
        'A new passphrase is required when completing a recovery-key restore.',
      )
    }
    assertValidPassphrase(passphraseToUse)

    const kdfParams = this.resolveKdfParams(options?.kdfParamsOverride)
    const vaultId = staged.payload.manifest.vaultId
    const nowIso = this.clock.nowIso()

    const targetVek = this.crypto.randomBytes(32)
    let recoveryWrapper: RecoveryKeyWrapper
    let backupRecoveryPublicKeyB64: string

    if (staged.usedCredentialKind === 'recovery-key') {
      const recBytes = staged.suppliedRecoveryKeyBytes
      if (!recBytes || recBytes.every((b) => b === 0)) {
        this.crypto.memzero(targetVek)
        throw new VaultError(
          'INVALID_RECOVERY_KEY',
          'Staged recovery restore has already been consumed or discarded; stage the backup again.',
        )
      }
      const recArtifacts = this.buildRecoveryArtifacts(vaultId, recBytes, targetVek, nowIso)
      recoveryWrapper = recArtifacts.wrapper
      backupRecoveryPublicKeyB64 = recArtifacts.backupRecoveryPublicKeyB64
    } else {
      // Passphrase restore: seal the fresh clean-device VEK to the vault's recovery public key
      // so the user's original recovery key continues working seamlessly on the restored device.
      backupRecoveryPublicKeyB64 = staged.payload.backupRecoveryPublicKeyB64
      recoveryWrapper = this.buildRecoveryWrapperForPublicKey(
        vaultId,
        backupRecoveryPublicKeyB64,
        targetVek,
        nowIso,
      )
    }

    try {
      const passphraseArtifacts = this.buildPassphraseArtifacts(
        vaultId,
        passphraseToUse,
        targetVek,
        kdfParams,
        nowIso,
      )

      const newMeta: VaultMetadata = {
        formatVersion: VAULT_FORMAT_VERSION,
        schemaVersion: staged.payload.manifest.schemaVersion,
        vaultId,
        createdAt: staged.payload.manifest.exportedAt,
        updatedAt: nowIso,
        inactivityTimeoutMs: staged.payload.inactivityTimeoutMs,
        backupPassphrasePublicKeyB64: passphraseArtifacts.backupPassphrasePublicKeyB64,
        backupPassphraseKdf: kdfParams,
        backupPassphraseSaltB64: passphraseArtifacts.backupPassphraseSaltB64,
        backupRecoveryPublicKeyB64,
        wrappers: {
          passphrase: passphraseArtifacts.wrapper,
          recovery: recoveryWrapper,
        },
      }

      const encryptedRecords: EncryptedRecordEnvelope[] = []
      for (const rec of staged.payload.records) {
        encryptedRecords.push(this.encryptRecordEnvelope(targetVek, vaultId, rec))
      }

      // Always mint a brand-new local device identity with ZERO paired peers!
      const freshDeviceLocal = this.createFreshDeviceLocalIdentity(vaultId, targetVek)

      await this.storage.replaceVaultAtomic({
        meta: newMeta,
        records: encryptedRecords,
        deviceLocal: freshDeviceLocal,
      })

      this.activateUnlockedSession(new Uint8Array(targetVek), newMeta)

      return {
        vaultId,
        deviceId: freshDeviceLocal.deviceId,
        restoredTotalRecords: encryptedRecords.length,
        activePairingIdentities: 0,
      }
    } finally {
      this.crypto.memzero(targetVek)
      if (staged.suppliedRecoveryKeyBytes) {
        this.crypto.memzero(staged.suppliedRecoveryKeyBytes)
      }
    }
  }

  /**
   * Evaluates recovery state and provides clear guidance when a recovery key has no surviving copy.
   */
  async diagnoseRecovery(options: {
    readonly hasBackupFile: boolean
    readonly recoveryKeyInput?: string
  }): Promise<RecoveryGuidance> {
    await this.init()
    const hasLocalVault = (await this.storage.getVaultMeta()) !== null
    return diagnoseRecoveryState(this.crypto, {
      hasLocalVault,
      hasBackupFile: options.hasBackupFile,
      ...(options.recoveryKeyInput !== undefined
        ? { recoveryKeyInput: options.recoveryKeyInput }
        : {}),
    })
  }
}
