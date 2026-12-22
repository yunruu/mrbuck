import { Ledger, type Change } from '../../domain/index.ts'
import type { VaultService } from '../../vault/vault-service.ts'

// Only this fixed identifier is visible in envelope metadata.
const recordId = 'mrbuck-ledger'
const writing = new WeakSet<VaultService>()

/** Single active vault writer. Callers must release returned projections on vault lock. */
export class LedgerVault {
  constructor(private readonly vault: VaultService) {}

  private async history(): Promise<Change[]> {
    const record = await this.vault.getRecord('transaction', recordId)
    if (!record) return []
    const { version, changes } = record.payload
    if (version !== 1 || !Array.isArray(changes)) throw new RangeError('Unsupported ledger record')
    return changes
  }

  async read(): Promise<Ledger> {
    return new Ledger(await this.history())
  }

  async commit(expectedRevision: number, changes: readonly Change[], approved: boolean): Promise<Ledger> {
    if (approved !== true || !Array.isArray(changes) || !changes.length) {
      throw new RangeError('Expected approved changes')
    }
    if (writing.has(this.vault)) throw new Error('Ledger write in progress')
    writing.add(this.vault)
    try {
      // Copy before the first await so no caller can change the approved batch.
      const batch = structuredClone(changes)
      const history = await this.history()
      if (history.length !== expectedRevision) throw new RangeError('Stale ledger revision')
      const next = history.concat(batch)
      const ledger = new Ledger(next)
      await this.vault.putRecord('transaction', recordId, { version: 1, changes: next })
      return ledger
    } finally {
      writing.delete(this.vault)
    }
  }
}
