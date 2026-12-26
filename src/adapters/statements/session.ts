import type { VaultService } from '../../vault/vault-service.ts'
import type { Ledger } from '../../domain/ledger.ts'
import { preview, type Statement, type Choice } from '../../domain/ingestion/review.ts'
import { LedgerVault, onJournal } from '../storage/ledger-vault.ts'

/** One unlocked session, one privately snapshotted preview and at most one write. */
export async function openReview(vault:VaultService, onClose:() => void = () => {}) {
  const storage = new LedgerVault(vault)
  const controller = new AbortController()
  let ledger:Ledger | undefined
  let batch:ReturnType<typeof preview>['changes'] = []
  let writing = false
  function close() {
    if (controller.signal.aborted) return
    ledger = undefined
    batch = []
    controller.abort()
    unsubscribe()
    unwatch()
    onClose()
  }
  const unsubscribe = vault.onLock(close)
  const unwatch=onJournal(vault,replaced=>{ if(replaced) close() })
  try {
    const loaded = await storage.read()
    if (controller.signal.aborted) throw new Error('Session ended')
    ledger = loaded
  } catch (error) {
    close()
    throw error
  }
  function current() {
    if (!ledger || writing) throw new Error('Reload ledger')
    return ledger
  }
  async function approve(approved:boolean) {
    const { revision } = current()
    if (approved !== true || !batch.length) throw new Error('Review and approve first')
    writing = true
    try {
      return await storage.commit(revision,batch,true)
    } finally {
      close()
    }
  }
  return {
    current, signal:controller.signal,
    cancel() { if (!writing) close() },
    invalidate() { batch = [] },
    review(month:string,files:Statement[],choices:ReadonlyMap<string,Choice>) {
      batch = []
      const result = preview(current(),month,files,choices)
      batch = structuredClone(result.changes)
      return result
    },
    async undo(change:{type:'unlink';left:string;right:string}|{type:'detach';source:string;account:string},
      approved:boolean) {
      if (!approved) throw new Error('Confirmation required')
      batch = [change]
      return approve(approved)
    },
    approve,
  }
}
