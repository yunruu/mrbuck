import Dexie, { type EntityTable, type Table } from 'dexie'
import type { VaultStoragePort, VaultStorageSnapshot } from '../../ports/storage.ts'
import type {
  DeviceLocalIdentity,
  EncryptedRecordEnvelope,
  VaultCollection,
  VaultMetadata,
} from '../../vault/types.ts'
import { VaultQuotaExceededError } from '../../vault/types.ts'

interface VaultMetaRow {
  readonly id: 'primary'
  readonly meta: VaultMetadata
}

interface DeviceLocalRow {
  readonly id: 'local'
  readonly deviceLocal: DeviceLocalIdentity
}

interface StoredRecordRow {
  readonly key: string
  readonly collection: VaultCollection
  readonly id: string
  readonly schemaVersion: number
  readonly recordVersion: number
  readonly updatedAt: string
  readonly nonce: Uint8Array
  readonly ciphertext: Uint8Array
}

export type DexieFaultHook = (operation: 'putRecords' | 'replaceVault' | 'saveMeta') => void

class MrBuckVaultDexie extends Dexie {
  vaultMeta!: EntityTable<VaultMetaRow, 'id'>
  records!: Table<StoredRecordRow, string>
  deviceLocal!: EntityTable<DeviceLocalRow, 'id'>

  constructor(databaseName: string) {
    super(databaseName)
    // Only opaque keys & collection enum are indexed; never financial values.
    this.version(1).stores({
      vaultMeta: 'id',
      records: 'key, collection',
      deviceLocal: 'id',
    })
  }
}

export function isQuotaExceededError(error: unknown): boolean {
  let current: unknown = error
  for (let depth = 0; depth < 6 && current && typeof current === 'object'; depth++) {
    const candidate = current as { name?: unknown; inner?: unknown; cause?: unknown }
    if (candidate.name === 'QuotaExceededError') return true
    current = candidate.inner ?? candidate.cause ?? null
  }
  return false
}

function normaliseStorageError(error: unknown): never {
  if (error instanceof VaultQuotaExceededError) throw error
  if (isQuotaExceededError(error)) {
    throw new VaultQuotaExceededError(
      'Local browser storage is full. Your existing vault was left unchanged.',
      { cause: error },
    )
  }
  throw error
}

function toStoredRow(env: EncryptedRecordEnvelope): StoredRecordRow {
  return {
    key: `${env.collection}:${env.id}`,
    collection: env.collection,
    id: env.id,
    schemaVersion: env.schemaVersion,
    recordVersion: env.recordVersion,
    updatedAt: env.updatedAt,
    nonce: new Uint8Array(env.nonce),
    ciphertext: new Uint8Array(env.ciphertext),
  }
}

function fromStoredRow(row: StoredRecordRow): EncryptedRecordEnvelope {
  return {
    collection: row.collection,
    id: row.id,
    schemaVersion: row.schemaVersion,
    recordVersion: row.recordVersion,
    updatedAt: row.updatedAt,
    nonce: new Uint8Array(row.nonce),
    ciphertext: new Uint8Array(row.ciphertext),
  }
}

export class DexieVaultStorage implements VaultStoragePort {
  private readonly db: MrBuckVaultDexie
  private faultHook: DexieFaultHook | null = null

  constructor(databaseName = 'mrbuck-vault-v1') {
    this.db = new MrBuckVaultDexie(databaseName)
  }

  /**
   * Test-only hook invoked inside the live Dexie `rw` transaction so rollback behaviour
   * on mid-transaction QuotaExceededError / AbortError can be verified against real IndexedDB.
   */
  setFaultHook(hook: DexieFaultHook | null): void {
    this.faultHook = hook
  }

  async getVaultMeta(): Promise<VaultMetadata | null> {
    const row = await this.db.vaultMeta.get('primary')
    return row ? structuredClone(row.meta) : null
  }

  async saveVaultMeta(meta: VaultMetadata): Promise<void> {
    try {
      await this.db.transaction('rw', this.db.vaultMeta, async () => {
        await this.db.vaultMeta.put({ id: 'primary', meta: structuredClone(meta) })
        this.faultHook?.('saveMeta')
      })
    } catch (error) {
      normaliseStorageError(error)
    }
  }

  async getRecord(
    collection: VaultCollection,
    id: string,
  ): Promise<EncryptedRecordEnvelope | null> {
    const row = await this.db.records.get(`${collection}:${id}`)
    return row ? fromStoredRow(row) : null
  }

  async listRecords(collection?: VaultCollection): Promise<readonly EncryptedRecordEnvelope[]> {
    const rows = collection
      ? await this.db.records.where('collection').equals(collection).toArray()
      : await this.db.records.toArray()
    return rows.map(fromStoredRow)
  }

  async putRecordsAtomic(
    records: readonly EncryptedRecordEnvelope[],
    updatedMeta?: VaultMetadata,
  ): Promise<void> {
    const rows = records.map(toStoredRow)
    try {
      await this.db.transaction('rw', this.db.records, this.db.vaultMeta, async () => {
        if (rows.length > 0) {
          await this.db.records.bulkPut(rows)
        }
        if (updatedMeta) {
          await this.db.vaultMeta.put({ id: 'primary', meta: structuredClone(updatedMeta) })
        }
        this.faultHook?.('putRecords')
      })
    } catch (error) {
      normaliseStorageError(error)
    }
  }

  async deleteRecordAtomic(
    collection: VaultCollection,
    id: string,
    updatedMeta?: VaultMetadata,
  ): Promise<void> {
    try {
      await this.db.transaction('rw', this.db.records, this.db.vaultMeta, async () => {
        await this.db.records.delete(`${collection}:${id}`)
        if (updatedMeta) {
          await this.db.vaultMeta.put({ id: 'primary', meta: structuredClone(updatedMeta) })
        }
      })
    } catch (error) {
      normaliseStorageError(error)
    }
  }

  async replaceVaultAtomic(params: {
    readonly meta: VaultMetadata
    readonly records: readonly EncryptedRecordEnvelope[]
    readonly deviceLocal: DeviceLocalIdentity
  }): Promise<void> {
    const rows = params.records.map(toStoredRow)
    try {
      await this.db.transaction(
        'rw',
        this.db.vaultMeta,
        this.db.records,
        this.db.deviceLocal,
        async () => {
          await this.db.records.clear()
          if (rows.length > 0) {
            await this.db.records.bulkPut(rows)
          }
          await this.db.vaultMeta.put({ id: 'primary', meta: structuredClone(params.meta) })
          await this.db.deviceLocal.put({
            id: 'local',
            deviceLocal: structuredClone(params.deviceLocal),
          })
          this.faultHook?.('replaceVault')
        },
      )
    } catch (error) {
      normaliseStorageError(error)
    }
  }

  async getDeviceLocal(): Promise<DeviceLocalIdentity | null> {
    const row = await this.db.deviceLocal.get('local')
    return row ? structuredClone(row.deviceLocal) : null
  }

  async saveDeviceLocal(deviceLocal: DeviceLocalIdentity): Promise<void> {
    try {
      await this.db.deviceLocal.put({
        id: 'local',
        deviceLocal: structuredClone(deviceLocal),
      })
    } catch (error) {
      normaliseStorageError(error)
    }
  }

  async inspectRawSnapshot(): Promise<VaultStorageSnapshot> {
    const [meta, records, deviceLocal] = await Promise.all([
      this.getVaultMeta(),
      this.listRecords(),
      this.getDeviceLocal(),
    ])
    return { meta, records, deviceLocal }
  }

  async deleteDatabase(): Promise<void> {
    await this.db.delete()
  }

  async close(): Promise<void> {
    this.db.close()
  }
}
