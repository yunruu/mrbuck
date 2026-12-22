import type { VaultStoragePort, VaultStorageSnapshot } from '../../ports/storage.ts'
import type {
  DeviceLocalIdentity,
  EncryptedRecordEnvelope,
  VaultCollection,
  VaultMetadata,
} from '../../vault/types.ts'
import { VaultQuotaExceededError } from '../../vault/types.ts'

export type MemoryStorageFault =
  | { readonly kind: 'quota-on-next-write' }
  | { readonly kind: 'abort-mid-replace' }
  | { readonly kind: 'quota-on-replace' }

function cloneEnvelope(env: EncryptedRecordEnvelope): EncryptedRecordEnvelope {
  return {
    ...env,
    nonce: new Uint8Array(env.nonce),
    ciphertext: new Uint8Array(env.ciphertext),
  }
}

function cloneMeta(meta: VaultMetadata | null): VaultMetadata | null {
  return meta ? structuredClone(meta) : null
}

function cloneDeviceLocal(device: DeviceLocalIdentity | null): DeviceLocalIdentity | null {
  return device ? structuredClone(device) : null
}

export class MemoryVaultStorage implements VaultStoragePort {
  private meta: VaultMetadata | null = null
  private records = new Map<string, EncryptedRecordEnvelope>()
  private deviceLocal: DeviceLocalIdentity | null = null
  private nextFault: MemoryStorageFault | null = null

  injectFault(fault: MemoryStorageFault | null): void {
    this.nextFault = fault
  }

  private consumeFault(expected: MemoryStorageFault['kind']): boolean {
    if (this.nextFault?.kind === expected) {
      this.nextFault = null
      return true
    }
    return false
  }

  private makeKey(collection: VaultCollection, id: string): string {
    return `${collection}:${id}`
  }

  async getVaultMeta(): Promise<VaultMetadata | null> {
    return cloneMeta(this.meta)
  }

  async saveVaultMeta(meta: VaultMetadata): Promise<void> {
    if (this.consumeFault('quota-on-next-write')) {
      throw new VaultQuotaExceededError()
    }
    this.meta = cloneMeta(meta)
  }

  async getRecord(
    collection: VaultCollection,
    id: string,
  ): Promise<EncryptedRecordEnvelope | null> {
    const found = this.records.get(this.makeKey(collection, id))
    return found ? cloneEnvelope(found) : null
  }

  async listRecords(collection?: VaultCollection): Promise<readonly EncryptedRecordEnvelope[]> {
    const out: EncryptedRecordEnvelope[] = []
    for (const env of this.records.values()) {
      if (!collection || env.collection === collection) {
        out.push(cloneEnvelope(env))
      }
    }
    return out
  }

  async putRecordsAtomic(
    records: readonly EncryptedRecordEnvelope[],
    updatedMeta?: VaultMetadata,
  ): Promise<void> {
    if (this.consumeFault('quota-on-next-write')) {
      throw new VaultQuotaExceededError()
    }
    // Atomic staging copy before commit
    const staged = new Map(this.records)
    for (const env of records) {
      staged.set(this.makeKey(env.collection, env.id), cloneEnvelope(env))
    }
    this.records = staged
    if (updatedMeta) {
      this.meta = cloneMeta(updatedMeta)
    }
  }

  async deleteRecordAtomic(
    collection: VaultCollection,
    id: string,
    updatedMeta?: VaultMetadata,
  ): Promise<void> {
    if (this.consumeFault('quota-on-next-write')) {
      throw new VaultQuotaExceededError()
    }
    const staged = new Map(this.records)
    staged.delete(this.makeKey(collection, id))
    this.records = staged
    if (updatedMeta) {
      this.meta = cloneMeta(updatedMeta)
    }
  }

  async replaceVaultAtomic(params: {
    readonly meta: VaultMetadata
    readonly records: readonly EncryptedRecordEnvelope[]
    readonly deviceLocal: DeviceLocalIdentity
  }): Promise<void> {
    if (this.consumeFault('quota-on-replace') || this.consumeFault('quota-on-next-write')) {
      throw new VaultQuotaExceededError()
    }
    // Build staged map before committing; abort leaves live vault untouched
    const staged = new Map<string, EncryptedRecordEnvelope>()
    const shouldAbort = this.consumeFault('abort-mid-replace')
    let count = 0
    for (const env of params.records) {
      count += 1
      if (shouldAbort && count >= Math.max(1, Math.floor(params.records.length / 2))) {
        throw new Error('Simulated interrupted write during atomic vault replace.')
      }
      staged.set(this.makeKey(env.collection, env.id), cloneEnvelope(env))
    }
    this.records = staged
    this.meta = cloneMeta(params.meta)
    this.deviceLocal = cloneDeviceLocal(params.deviceLocal)
  }

  async getDeviceLocal(): Promise<DeviceLocalIdentity | null> {
    return cloneDeviceLocal(this.deviceLocal)
  }

  async saveDeviceLocal(deviceLocal: DeviceLocalIdentity): Promise<void> {
    if (this.consumeFault('quota-on-next-write')) {
      throw new VaultQuotaExceededError()
    }
    this.deviceLocal = cloneDeviceLocal(deviceLocal)
  }

  async inspectRawSnapshot(): Promise<VaultStorageSnapshot> {
    return {
      meta: cloneMeta(this.meta),
      records: await this.listRecords(),
      deviceLocal: cloneDeviceLocal(this.deviceLocal),
    }
  }

  async close(): Promise<void> {
    // No external handles to close
  }
}
