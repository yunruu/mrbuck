import type {
  Argon2idParams,
  BiometricAssertRequest,
  BiometricCapability,
  BiometricEnrollRequest,
  BiometricEnrollResult,
  BiometricPrfPort,
  Clock,
  PairedPeerTrust,
  TimerHandle,
  VaultCollection,
  VaultStorageSnapshot,
} from '../../src/index.ts'

export const TEST_FAST_KDF_PARAMS: Argon2idParams = {
  algorithm: 'argon2id13',
  opsLimit: 1,
  memLimitBytes: 8 * 1024 * 1024, // 8 MiB fast profile ONLY for high-volume unit test loops
}

export const SYNTHETIC_FINANCIAL_CANARIES: readonly string[] = [
  'Kopi stall',
  'DBS Multiplier 8821',
  'Salary ACME Pte Ltd',
  'OCBC Frank 4410',
  'UOB One 7792',
  'Hawker Chicken Rice',
  'SGD-CANARY-9918',
  'MRT SimplyGo Bukit Timah',
  'FairPrice Finest Tiong Bahru',
  'Emergency Reserve 425000',
] as const

export class FakeClock implements Clock {
  private currentMs: number
  private nextHandle = 1
  private timers = new Map<number, { readonly dueMs: number; readonly callback: () => void }>()

  constructor(initialIso = '2026-12-22T00:00:00.000Z') {
    this.currentMs = Date.parse(initialIso)
  }

  nowMs(): number {
    return this.currentMs
  }

  nowIso(): string {
    return new Date(this.currentMs).toISOString()
  }

  setTimeout(callback: () => void, delayMs: number): TimerHandle {
    const id = this.nextHandle++
    this.timers.set(id, { dueMs: this.currentMs + delayMs, callback })
    return id
  }

  clearTimeout(handle: TimerHandle): void {
    this.timers.delete(handle)
  }

  advance(ms: number): void {
    const targetMs = this.currentMs + ms
    while (true) {
      let nextDueId: number | null = null
      let nextDueMs = Infinity
      for (const [id, entry] of this.timers) {
        if (entry.dueMs <= targetMs && entry.dueMs < nextDueMs) {
          nextDueMs = entry.dueMs
          nextDueId = id
        }
      }
      if (nextDueId === null) break
      const entry = this.timers.get(nextDueId)
      this.timers.delete(nextDueId)
      this.currentMs = nextDueMs
      entry?.callback()
    }
    this.currentMs = targetMs
  }
}

export class MockBiometricPrfPort implements BiometricPrfPort {
  capability: BiometricCapability
  failEnrollMessage: string | null = null
  failEvaluateMessage: string | null = null
  corruptEvaluateOutput = false

  private enrolledCredentials = new Map<string, Uint8Array>()

  constructor(options?: Partial<BiometricCapability>) {
    this.capability = {
      available: options?.available ?? true,
      prfSupported: options?.prfSupported ?? true,
      reason: options?.reason ?? 'Mock platform authenticator with PRF.',
    }
  }

  async detectCapability(): Promise<BiometricCapability> {
    return { ...this.capability }
  }

  async enrollPrf(request: BiometricEnrollRequest): Promise<BiometricEnrollResult> {
    if (!this.capability.available || !this.capability.prfSupported) {
      throw new Error(this.capability.reason)
    }
    if (this.failEnrollMessage) {
      throw new Error(this.failEnrollMessage)
    }
    const credentialId = new Uint8Array(16)
    credentialId.set([0xca, 0xfe, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06])
    const seed = new Uint8Array(32)
    for (let i = 0; i < 32; i++) {
      seed[i] = ((request.prfSalt[i] ?? 0) ^ (i * 17 + 0x5a)) & 0xff
    }
    this.enrolledCredentials.set(Buffer.from(credentialId).toString('hex'), seed)
    return {
      credentialId,
      prfOutput: new Uint8Array(seed),
    }
  }

  async evaluatePrf(request: BiometricAssertRequest): Promise<Uint8Array> {
    if (this.failEvaluateMessage) {
      throw new Error(this.failEvaluateMessage)
    }
    const stored = this.enrolledCredentials.get(Buffer.from(request.credentialId).toString('hex'))
    if (!stored) {
      throw new Error('Credential not found in authenticator.')
    }
    if (this.corruptEvaluateOutput) {
      const wrong = new Uint8Array(stored)
      wrong[0] = (wrong[0] ?? 0) ^ 0xff
      return wrong
    }
    return new Uint8Array(stored)
  }
}

export interface SyntheticVaultItem {
  readonly collection: VaultCollection
  readonly id: string
  readonly payload: Record<string, unknown>
}

export function generateSyntheticVaultDataset(transactionCount = 10_000): {
  readonly items: readonly SyntheticVaultItem[]
  readonly pairedPeers: readonly PairedPeerTrust[]
} {
  const merchants = [
    'Kopi stall',
    'Hawker Chicken Rice',
    'MRT SimplyGo Bukit Timah',
    'FairPrice Finest Tiong Bahru',
    'Salary ACME Pte Ltd',
    'SP Services Utilities',
    'Singtel Mobile Plan',
    'Cold Storage Great World',
  ] as const
  const accounts = ['DBS Multiplier 8821', 'OCBC Frank 4410', 'UOB One 7792'] as const
  const categories = ['food', 'transport', 'utilities', 'groceries', 'income', 'shopping'] as const

  const items: SyntheticVaultItem[] = []

  for (let i = 0; i < transactionCount; i++) {
    const day = (i % 28) + 1
    const month = (i % 12) + 1
    const year = 2025 + Math.floor(i / 5000)
    const isIncome = i % 25 === 0
    const amountMinor = isIncome ? 425_000 : -((i % 97) * 100 + 50)
    items.push({
      collection: 'transaction',
      id: `tx-${String(i + 1).padStart(5, '0')}`,
      payload: {
        account: accounts[i % accounts.length],
        merchant: merchants[i % merchants.length],
        categoryId: categories[i % categories.length],
        amountMinor,
        currency: 'SGD',
        postedDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        marker: i === 0 ? 'SGD-CANARY-9918' : `ref-${i + 1}`,
      },
    })
  }

  for (let r = 0; r < 50; r++) {
    items.push({
      collection: 'rule',
      id: `rule-${String(r + 1).padStart(3, '0')}`,
      payload: {
        pattern: r === 0 ? 'Kopi stall' : `merchant-pattern-${r + 1}`,
        categoryId: categories[r % categories.length],
        priority: r + 1,
        enabled: true,
      },
    })
  }

  const palette = ['#FFD65A', '#FFA6C9', '#87DFB8', '#C6B5FF', '#4A7FA7', '#1A3D63'] as const
  for (let p = 0; p < 12; p++) {
    items.push({
      collection: 'preference',
      id: `pref-${String(p + 1).padStart(2, '0')}`,
      payload: {
        key: p === 0 ? 'category-colour-food' : `pref-key-${p + 1}`,
        value: palette[p % palette.length],
        label: p === 0 ? 'Emergency Reserve 425000' : `Preference ${p + 1}`,
      },
    })
  }

  for (let b = 0; b < 6; b++) {
    items.push({
      collection: 'balance',
      id: `bal-${String(b + 1).padStart(2, '0')}`,
      payload: {
        accountName: accounts[b % accounts.length],
        asOfDate: '2026-12-22',
        amountMinor: 1_250_000 + b * 150_000,
        currency: 'SGD',
      },
    })
  }

  const pairedPeers: PairedPeerTrust[] = [
    {
      peerDeviceId: 'old-peer-iphone-17-001',
      peerPublicKeyB64: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      label: 'Old Paired iPhone',
      pairedAt: '2026-12-20T09:00:00.000Z',
      revoked: false,
    },
    {
      peerDeviceId: 'old-peer-ipad-002',
      peerPublicKeyB64: 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
      label: 'Old Paired iPad',
      pairedAt: '2026-12-21T09:00:00.000Z',
      revoked: false,
    },
  ]

  return { items, pairedPeers }
}

/**
 * Exhaustively scans a raw storage snapshot (meta, encrypted envelopes, binary ciphertexts,
 * base64 forms, and deviceLocal) for any plaintext occurrence of financial canary markers.
 */
export function findCanariesInSnapshot(
  snapshot: VaultStorageSnapshot,
  canaries: readonly string[] = SYNTHETIC_FINANCIAL_CANARIES,
): readonly string[] {
  const parts: string[] = []
  parts.push(JSON.stringify(snapshot.meta))
  parts.push(JSON.stringify(snapshot.deviceLocal))
  const decoder = new TextDecoder('utf-8', { fatal: false })

  for (const env of snapshot.records) {
    parts.push(env.collection, env.id, String(env.schemaVersion), String(env.recordVersion), env.updatedAt)
    parts.push(decoder.decode(env.nonce))
    parts.push(decoder.decode(env.ciphertext))
    parts.push(Buffer.from(env.ciphertext).toString('base64'))
  }

  const haystack = parts.join('\n')
  const hits: string[] = []
  for (const canary of canaries) {
    if (haystack.includes(canary)) {
      hits.push(canary)
    }
    const b64 = Buffer.from(canary, 'utf8').toString('base64').replace(/=+$/, '')
    if (b64.length >= 8 && haystack.includes(b64)) {
      hits.push(`${canary} (base64)`)
    }
  }
  return hits
}

export function findCanariesInBytes(
  bytes: Uint8Array,
  canaries: readonly string[] = SYNTHETIC_FINANCIAL_CANARIES,
): readonly string[] {
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  const b64All = Buffer.from(bytes).toString('base64')
  const hits: string[] = []
  for (const canary of canaries) {
    if (utf8.includes(canary) || b64All.includes(canary)) {
      hits.push(canary)
    }
  }
  return hits
}
