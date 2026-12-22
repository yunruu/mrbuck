import type { DeviceLocalIdentity, EncryptedRecordEnvelope, VaultMetadata } from '../vault/types.ts'

export interface VaultStorageSnapshot {
  readonly meta: VaultMetadata | null
  readonly records: readonly EncryptedRecordEnvelope[]
  readonly deviceLocal: DeviceLocalIdentity | null
}

export interface VaultStoragePort {
  getVaultMeta(): Promise<VaultMetadata | null>
  saveVaultMeta(meta: VaultMetadata): Promise<void>

  getRecord(collection: EncryptedRecordEnvelope['collection'], id: string): Promise<EncryptedRecordEnvelope | null>
  listRecords(collection?: EncryptedRecordEnvelope['collection']): Promise<readonly EncryptedRecordEnvelope[]>
  putRecordsAtomic(
    records: readonly EncryptedRecordEnvelope[],
    updatedMeta?: VaultMetadata,
  ): Promise<void>
  deleteRecordAtomic(
    collection: EncryptedRecordEnvelope['collection'],
    id: string,
    updatedMeta?: VaultMetadata,
  ): Promise<void>

  /**
   * Atomically replaces vault metadata, all encrypted records, and optionally local device identity
   * in a single storage transaction. If any write fails (including QuotaExceededError), the entire
   * transaction must roll back leaving the prior vault unchanged.
   */
  replaceVaultAtomic(params: {
    readonly meta: VaultMetadata
    readonly records: readonly EncryptedRecordEnvelope[]
    readonly deviceLocal: DeviceLocalIdentity
  }): Promise<void>

  getDeviceLocal(): Promise<DeviceLocalIdentity | null>
  saveDeviceLocal(deviceLocal: DeviceLocalIdentity): Promise<void>

  /**
   * Non-destructive read-only snapshot used for diagnostics and verification tests.
   */
  inspectRawSnapshot(): Promise<VaultStorageSnapshot>

  close(): Promise<void>
}
