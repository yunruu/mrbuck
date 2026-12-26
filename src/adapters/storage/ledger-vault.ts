import { Ledger, type Change } from '../../domain/index.ts'
import type { VaultService } from '../../vault/vault-service.ts'

// Only this fixed identifier is visible in envelope metadata.
const recordId = 'mrbuck-ledger'
const writing = new WeakSet<VaultService>()

// Serialize the revision check and write across approved ledger and planning commands.
export async function withWriter<T>(vault:VaultService, work:()=>Promise<T>):Promise<T> {
  if (writing.has(vault)) throw new Error('Ledger write in progress')
  writing.add(vault)
  try { return await work() } finally { writing.delete(vault) }
}

/** Single active vault writer. Callers must release returned projections on vault lock. */
export class LedgerVault {
  constructor(private readonly vault: VaultService) {}

  private async history(): Promise<{changes:Change[],ends:number[]}> {
    const record = await this.vault.getRecord('transaction', recordId)
    if (!record) return {changes:[],ends:[]}
    const { version, changes } = record.payload
    if (version !== 1 || !Array.isArray(changes)) throw new RangeError('Unsupported ledger record')
    return {changes,ends:Array.isArray(record.payload.ends)?record.payload.ends:[changes.length]}
  }

  async read(): Promise<Ledger> {
    return new Ledger((await this.history()).changes)
  }

  async commit(expectedRevision: number, changes: readonly Change[], approved: boolean): Promise<Ledger> {
    if (approved !== true || !Array.isArray(changes) || !changes.length) {
      throw new RangeError('Expected approved changes')
    }
    return withWriter(this.vault,async () => {
      // Copy before the first await so no caller can change the approved batch.
      const batch = structuredClone(changes)
      const {changes:history,ends} = await this.history()
      if (history.length !== expectedRevision) throw new RangeError('Stale ledger revision')
      const next = history.concat(batch)
      const ledger = new Ledger(next)
      await this.vault.putRecord('transaction', recordId, { version: 1, changes: next, ends:[...ends,next.length] })
      queueMicrotask(()=>changed(this.vault))
      return ledger
    })
  }
}

const subscribers=new WeakMap<VaultService,Set<(replaced:boolean)=>void>>()
export function onJournal(vault:VaultService,listener:(replaced:boolean)=>void){
  const listeners=subscribers.get(vault)??new Set()
  subscribers.set(vault,listeners)
  listeners.add(listener)
  return ()=>listeners.delete(listener)
}
export function changed(vault:VaultService,replaced=false){
  for(const listener of subscribers.get(vault)??[]) {
    try { listener(replaced) } catch { /* A listener cannot undo a committed journal. */ }
  }
}
