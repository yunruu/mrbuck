import type { Argon2idParams } from '../ports/crypto.ts'

export const VAULT_FORMAT_VERSION = 1 as const
export const VAULT_SCHEMA_VERSION = 1 as const
export const BACKUP_FORMAT_VERSION = 1 as const
export const DEFAULT_INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000 // 5 minutes
export const MIN_INACTIVITY_TIMEOUT_MS = 5_000
export const MAX_INACTIVITY_TIMEOUT_MS = 24 * 60 * 60 * 1000

export type VaultCollection = 'transaction' | 'rule' | 'preference' | 'balance' | 'settings'

export const VAULT_COLLECTIONS: readonly VaultCollection[] = [
  'transaction',
  'rule',
  'preference',
  'balance',
  'settings',
] as const

export type KeyWrapperKind = 'passphrase' | 'recovery' | 'webauthn-prf'

export interface PassphraseKeyWrapper {
  readonly id: string
  readonly kind: 'passphrase'
  readonly kdf: Argon2idParams
  readonly saltB64: string
  readonly nonceB64: string
  readonly wrappedKeyB64: string
  readonly createdAt: string
}

export interface RecoveryKeyWrapper {
  readonly id: string
  readonly kind: 'recovery'
  readonly ephemeralPublicKeyB64: string
  readonly nonceB64: string
  readonly wrappedKeyB64: string
  readonly createdAt: string
}

export interface WebAuthnPrfKeyWrapper {
  readonly id: string
  readonly kind: 'webauthn-prf'
  readonly rpId: string
  readonly credentialIdB64: string
  readonly prfSaltB64: string
  readonly hkdfSaltB64: string
  readonly nonceB64: string
  readonly wrappedKeyB64: string
  readonly createdAt: string
}

export type VaultKeyWrapper = PassphraseKeyWrapper | RecoveryKeyWrapper | WebAuthnPrfKeyWrapper

/**
 * Unencrypted vault header stored in IndexedDB `vaultMeta`.
 * INVARIANT: Must NEVER contain financial values, merchant/account/category names,
 * user passphrases, raw recovery keys, or device pairing credentials.
 */
export interface VaultMetadata {
  readonly formatVersion: typeof VAULT_FORMAT_VERSION
  readonly schemaVersion: number
  readonly vaultId: string
  readonly createdAt: string
  readonly updatedAt: string
  readonly inactivityTimeoutMs: number
  readonly backupPassphrasePublicKeyB64: string
  readonly backupPassphraseKdf: Argon2idParams
  readonly backupPassphraseSaltB64: string
  readonly backupRecoveryPublicKeyB64: string
  readonly wrappers: {
    readonly passphrase: PassphraseKeyWrapper
    readonly recovery: RecoveryKeyWrapper
    readonly webauthnPrf?: WebAuthnPrfKeyWrapper
  }
}

/**
 * Encrypted record envelope persisted in IndexedDB `records`.
 * INVARIANT: `id` must be an opaque identifier (never containing financial text).
 */
export interface EncryptedRecordEnvelope {
  readonly collection: VaultCollection
  readonly id: string
  readonly schemaVersion: number
  readonly recordVersion: number
  readonly updatedAt: string
  readonly nonce: Uint8Array
  readonly ciphertext: Uint8Array
}

export interface DecryptedRecord<TPayload = Record<string, unknown>> {
  readonly collection: VaultCollection
  readonly id: string
  readonly schemaVersion: number
  readonly recordVersion: number
  readonly updatedAt: string
  readonly payload: TPayload
}

/**
 * Local-only device identity and pairing trust records.
 * INVARIANT: Strictly excluded from backups and NEVER imported/activated during restore.
 */
export interface PairedPeerTrust {
  readonly peerDeviceId: string
  readonly peerPublicKeyB64: string
  readonly label: string
  readonly pairedAt: string
  readonly revoked: boolean
}

export interface DeviceLocalIdentity {
  readonly replication?: {readonly nonce:string; readonly ciphertext:string}
  readonly deviceId: string
  readonly createdAt: string
  readonly localIdentityPublicKeyB64: string
  readonly encryptedIdentitySeedNonceB64: string
  readonly encryptedIdentitySeedCiphertextB64: string
  readonly pairedPeers: readonly PairedPeerTrust[]
}

export interface BackupReminderConfig {
  readonly enabled: boolean
  readonly intervalDays: number
  readonly lastBackupAt: string | null
  readonly snoozedUntil: string | null
  readonly dismissedUntil: string | null
}

export interface BackupReminderStatus {
  readonly due: boolean
  readonly reason: 'disabled' | 'snoozed' | 'dismissed' | 'never_backed_up' | 'overdue' | 'up_to_date'
  readonly nextDueAt: string | null
  readonly daysSinceLastBackup: number | null
}

export interface VaultSecuritySettings {
  readonly inactivityTimeoutMs: number
  readonly backupReminder: BackupReminderConfig
}

export interface SealedBackupKeyDescriptor {
  readonly ephemeralPublicKeyB64: string
  readonly nonceB64: string
  readonly ciphertextB64: string
}

export interface PassphraseSealedBackupKey extends SealedBackupKeyDescriptor {
  readonly kdf: Argon2idParams
  readonly saltB64: string
}

export interface BackupOuterHeader {
  readonly formatVersion: typeof BACKUP_FORMAT_VERSION
  readonly backupId: string
  readonly vaultId: string
  readonly schemaVersion: number
  readonly createdAt: string
  readonly chunkSize: number
  readonly streamHeaderB64: string
  readonly wrappers: {
    readonly passphrase: PassphraseSealedBackupKey
    readonly recovery: SealedBackupKeyDescriptor
  }
}

export interface BackupInnerManifest {
  readonly formatVersion: typeof BACKUP_FORMAT_VERSION
  readonly vaultId: string
  readonly schemaVersion: number
  readonly exportedAt: string
  readonly totalRecords: number
  readonly countsByCollection: Record<VaultCollection, number>
  readonly contentDigestHex: string
  readonly pairingCredentialsIncluded: false
}

export interface BackupPlaintextRecord {
  readonly collection: VaultCollection
  readonly id: string
  readonly schemaVersion: number
  readonly recordVersion: number
  readonly updatedAt: string
  readonly payload: Record<string, unknown>
}

export interface BackupInnerPayload {
  readonly manifest: BackupInnerManifest
  readonly inactivityTimeoutMs: number
  readonly backupRecoveryPublicKeyB64: string
  readonly records: readonly BackupPlaintextRecord[]
}

export interface RestorePreview {
  readonly backupId: string
  readonly backupVaultId: string
  readonly exportedAt: string
  readonly schemaVersion: number
  readonly incomingTotalRecords: number
  readonly incomingCountsByCollection: Record<VaultCollection, number>
  readonly existingVaultPresent: boolean
  readonly existingVaultId: string | null
  readonly existingTotalRecords: number
  readonly existingCountsByCollection: Record<VaultCollection, number>
  readonly willReplaceExistingVault: boolean
  readonly activePairingIdentitiesAfterRestore: 0
  readonly recoveryRoute: 'passphrase' | 'recovery-key'
}

export type RestoreCredential =
  | { readonly kind: 'passphrase'; readonly passphrase: string }
  | { readonly kind: 'recovery-key'; readonly recoveryKey: string }

export interface StagedBackupRestore {
  readonly preview: RestorePreview
  readonly header: BackupOuterHeader
  readonly payload: BackupInnerPayload
  readonly usedCredentialKind: 'passphrase' | 'recovery-key'
  readonly suppliedPassphrase?: string
  readonly suppliedRecoveryKeyBytes?: Uint8Array
}

export type VaultErrorCode =
  | 'VAULT_NOT_INITIALIZED'
  | 'VAULT_ALREADY_INITIALIZED'
  | 'VAULT_LOCKED'
  | 'INVALID_CREDENTIALS'
  | 'INVALID_RECOVERY_KEY'
  | 'INVALID_PASSPHRASE'
  | 'INVALID_KDF_PARAMS'
  | 'INVALID_RECORD'
  | 'BIOMETRIC_UNAVAILABLE'
  | 'BIOMETRIC_FAILED'
  | 'BACKUP_CORRUPT'
  | 'BACKUP_TRUNCATED'
  | 'BACKUP_UNSUPPORTED_VERSION'
  | 'BACKUP_PAIRING_FORBIDDEN'
  | 'STORAGE_QUOTA_EXCEEDED'
  | 'STORAGE_CORRUPT'
  | 'RECOVERY_NO_SURVIVING_COPY'
  | 'INVALID_SETTINGS'

export class VaultError extends Error {
  readonly code: VaultErrorCode

  constructor(code: VaultErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'VaultError'
    this.code = code
  }
}

export class VaultQuotaExceededError extends VaultError {
  constructor(message = 'Local browser storage is full. Your existing vault was left unchanged.', options?: ErrorOptions) {
    super('STORAGE_QUOTA_EXCEEDED', message, options)
    this.name = 'VaultQuotaExceededError'
  }
}
