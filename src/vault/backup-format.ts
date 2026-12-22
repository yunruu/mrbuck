import type { Argon2idParams, CryptoEngine } from '../ports/crypto.ts'
import type {
  BackupInnerManifest,
  BackupInnerPayload,
  BackupOuterHeader,
  BackupPlaintextRecord,
  VaultCollection,
} from './types.ts'
import {
  BACKUP_FORMAT_VERSION,
  MAX_INACTIVITY_TIMEOUT_MS,
  MIN_INACTIVITY_TIMEOUT_MS,
  VAULT_COLLECTIONS,
  VaultError,
} from './types.ts'
import { assertSafeKdfParams, type KdfPolicyOptions } from './kdf-policy.ts'

export const BACKUP_MAGIC = new Uint8Array([0x4d, 0x52, 0x42, 0x4b, 0x42, 0x41, 0x4b, 0x31]) // "MRBKBAK1"
export const DEFAULT_BACKUP_CHUNK_SIZE = 64 * 1024 // 64 KiB
export const MAX_BACKUP_HEADER_BYTES = 64 * 1024 // 64 KiB
export const MAX_BACKUP_PLAINTEXT_BYTES = 64 * 1024 * 1024 // 64 MiB anti-DoS cap
export const MAX_BACKUP_CHUNK_SIZE = 1024 * 1024 // 1 MiB

const UTF8_ENCODER = new TextEncoder()
const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true })
const COLLECTION_SET = new Set<string>(VAULT_COLLECTIONS)

const PASSPHRASE_BACKUP_X25519_INFO = 'mrbuck:backup-passphrase-x25519:v1'
const RECOVERY_BACKUP_X25519_INFO = 'mrbuck:backup-recovery-x25519:v1'

const FORBIDDEN_PAIRING_KEYS = new Set([
  'deviceLocal',
  'pairedPeers',
  'localIdentitySecretSeedB64',
  'encryptedIdentitySeedCiphertextB64',
  'pairingCredentials',
  'pairingIdentity',
  'peerPrivateKey',
])

function writeUint32BE(value: number): Uint8Array {
  const buf = new Uint8Array(4)
  const view = new DataView(buf.buffer)
  view.setUint32(0, value, false)
  return buf
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  if (offset + 4 > bytes.length) {
    throw new VaultError('BACKUP_TRUNCATED', 'Encrypted backup ended unexpectedly.')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 4)
  return view.getUint32(0, false)
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  let total = 0
  for (const chunk of chunks) total += chunk.length
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}

function buildWrapperAad(
  headerCore: {
    readonly formatVersion: number
    readonly backupId: string
    readonly vaultId: string
    readonly schemaVersion: number
    readonly createdAt: string
    readonly chunkSize: number
    readonly streamHeaderB64: string
  },
  kind: 'passphrase' | 'recovery',
): Uint8Array {
  return UTF8_ENCODER.encode(
    `mrbuck:backup-wrapper:v1|${headerCore.formatVersion}|${headerCore.backupId}|${headerCore.vaultId}|${headerCore.schemaVersion}|${headerCore.createdAt}|${headerCore.chunkSize}|${headerCore.streamHeaderB64}|${kind}`,
  )
}

function buildChunkAad(crypto: CryptoEngine, headerDigest: Uint8Array, chunkIndex: number): Uint8Array {
  const combined = new Uint8Array(headerDigest.length + 4)
  combined.set(headerDigest, 0)
  combined.set(writeUint32BE(chunkIndex), headerDigest.length)
  return crypto.blake2b(combined, 32)
}

export function createEmptyCollectionCounts(): Record<VaultCollection, number> {
  return {
    transaction: 0,
    rule: 0,
    preference: 0,
    balance: 0,
    settings: 0,
  }
}

export function derivePassphraseBackupKeyPair(
  crypto: CryptoEngine,
  passphraseSeed: Uint8Array,
  salt: Uint8Array,
) {
  const x25519Seed = crypto.deriveSubkey(passphraseSeed, salt, PASSPHRASE_BACKUP_X25519_INFO, 32)
  try {
    return crypto.deriveX25519KeyPair(x25519Seed)
  } finally {
    crypto.memzero(x25519Seed)
  }
}

export function deriveRecoveryBackupKeyPair(
  crypto: CryptoEngine,
  recoveryKeyBytes: Uint8Array,
  vaultId: string,
) {
  const salt = crypto.blake2b(UTF8_ENCODER.encode(`mrbuck:recovery-backup-salt:v1|${vaultId}`), 32)
  const x25519Seed = crypto.deriveSubkey(recoveryKeyBytes, salt, RECOVERY_BACKUP_X25519_INFO, 32)
  try {
    return crypto.deriveX25519KeyPair(x25519Seed)
  } finally {
    crypto.memzero(salt)
    crypto.memzero(x25519Seed)
  }
}

function canonicalSortValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalSortValue)
  }
  if (value !== null && typeof value === 'object') {
    const sorted: Record<string, unknown> = {}
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    )
    for (const [k, v] of entries) {
      sorted[k] = canonicalSortValue(v)
    }
    return sorted
  }
  return value
}

export function computeRecordsContentDigestHex(
  crypto: CryptoEngine,
  records: readonly BackupPlaintextRecord[],
): string {
  const sortedRecords = [...records].sort((a, b) => {
    if (a.collection !== b.collection) return a.collection < b.collection ? -1 : 1
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
  const canonicalJson = JSON.stringify(canonicalSortValue(sortedRecords))
  const bytes = UTF8_ENCODER.encode(canonicalJson)
  const digest = crypto.blake2b(bytes, 32)
  const hex = crypto.toHex(digest)
  crypto.memzero(bytes)
  crypto.memzero(digest)
  return hex
}

export interface EncodeBackupInput {
  readonly vaultId: string
  readonly schemaVersion: number
  readonly createdAt: string
  readonly inactivityTimeoutMs: number
  readonly backupPassphrasePublicKeyB64: string
  readonly backupPassphraseKdf: Argon2idParams
  readonly backupPassphraseSaltB64: string
  readonly backupRecoveryPublicKeyB64: string
  readonly records: readonly BackupPlaintextRecord[]
  readonly chunkSize?: number
}

export function encodeEncryptedBackup(
  crypto: CryptoEngine,
  input: EncodeBackupInput,
): { readonly bytes: Uint8Array; readonly header: BackupOuterHeader; readonly manifest: BackupInnerManifest } {
  const chunkSize = input.chunkSize ?? DEFAULT_BACKUP_CHUNK_SIZE
  if (!Number.isInteger(chunkSize) || chunkSize < 1024 || chunkSize > MAX_BACKUP_CHUNK_SIZE) {
    throw new VaultError('BACKUP_CORRUPT', 'Invalid backup chunk size.')
  }

  const counts = createEmptyCollectionCounts()
  for (const record of input.records) {
    if (!COLLECTION_SET.has(record.collection)) {
      throw new VaultError('INVALID_RECORD', `Unsupported collection: ${String(record.collection)}`)
    }
    counts[record.collection] += 1
  }

  const contentDigestHex = computeRecordsContentDigestHex(crypto, input.records)
  const manifest: BackupInnerManifest = {
    formatVersion: BACKUP_FORMAT_VERSION,
    vaultId: input.vaultId,
    schemaVersion: input.schemaVersion,
    exportedAt: input.createdAt,
    totalRecords: input.records.length,
    countsByCollection: counts,
    contentDigestHex,
    pairingCredentialsIncluded: false,
  }

  const innerPayload: BackupInnerPayload = {
    manifest,
    inactivityTimeoutMs: input.inactivityTimeoutMs,
    backupRecoveryPublicKeyB64: input.backupRecoveryPublicKeyB64,
    records: input.records,
  }

  const plaintextBytes = UTF8_ENCODER.encode(JSON.stringify(innerPayload))
  if (plaintextBytes.length > MAX_BACKUP_PLAINTEXT_BYTES) {
    crypto.memzero(plaintextBytes)
    throw new VaultError('INVALID_RECORD', 'Vault exceeds the backup restore size limit.')
  }
  const backupKey = crypto.randomBytes(32)
  const pushSession = crypto.createSecretStreamPush(backupKey)

  try {
    const backupId = crypto.randomUuid()
    const streamHeaderB64 = crypto.toBase64(pushSession.header)
    const headerCore = {
      formatVersion: BACKUP_FORMAT_VERSION,
      backupId,
      vaultId: input.vaultId,
      schemaVersion: input.schemaVersion,
      createdAt: input.createdAt,
      chunkSize,
      streamHeaderB64,
    } as const

    const passphrasePk = crypto.fromBase64(input.backupPassphrasePublicKeyB64)
    const recoveryPk = crypto.fromBase64(input.backupRecoveryPublicKeyB64)

    const passphraseSealed = crypto.sealWithAad(
      backupKey,
      passphrasePk,
      buildWrapperAad(headerCore, 'passphrase'),
    )
    const recoverySealed = crypto.sealWithAad(
      backupKey,
      recoveryPk,
      buildWrapperAad(headerCore, 'recovery'),
    )

    const header: BackupOuterHeader = {
      ...headerCore,
      wrappers: {
        passphrase: {
          kdf: input.backupPassphraseKdf,
          saltB64: input.backupPassphraseSaltB64,
          ephemeralPublicKeyB64: crypto.toBase64(passphraseSealed.ephemeralPublicKey),
          nonceB64: crypto.toBase64(passphraseSealed.nonce),
          ciphertextB64: crypto.toBase64(passphraseSealed.ciphertext),
        },
        recovery: {
          ephemeralPublicKeyB64: crypto.toBase64(recoverySealed.ephemeralPublicKey),
          nonceB64: crypto.toBase64(recoverySealed.nonce),
          ciphertextB64: crypto.toBase64(recoverySealed.ciphertext),
        },
      },
    }

    const headerBytes = UTF8_ENCODER.encode(JSON.stringify(header))
    if (headerBytes.length > MAX_BACKUP_HEADER_BYTES) {
      throw new VaultError('BACKUP_CORRUPT', 'Backup header exceeds maximum allowed size.')
    }
    const headerLengthBytes = writeUint32BE(headerBytes.length)
    const headerDigest = crypto.blake2b(concatBytes([BACKUP_MAGIC, headerLengthBytes, headerBytes]), 32)

    const outputParts: Uint8Array[] = [BACKUP_MAGIC, headerLengthBytes, headerBytes]

    const totalChunks = Math.max(1, Math.ceil(plaintextBytes.length / chunkSize))
    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
      const start = chunkIndex * chunkSize
      const end = Math.min(plaintextBytes.length, start + chunkSize)
      const slice = plaintextBytes.subarray(start, end)
      const isFinal = chunkIndex === totalChunks - 1
      const aad = buildChunkAad(crypto, headerDigest, chunkIndex)
      const frameCiphertext = pushSession.push(slice, aad, isFinal)
      outputParts.push(writeUint32BE(frameCiphertext.length))
      outputParts.push(frameCiphertext)
    }

    crypto.memzero(headerDigest)
    return {
      bytes: concatBytes(outputParts),
      header,
      manifest,
    }
  } finally {
    pushSession.dispose()
    crypto.memzero(backupKey)
    crypto.memzero(plaintextBytes)
  }
}

export function parseBackupOuterHeader(
  crypto: CryptoEngine,
  backupBytes: Uint8Array,
  kdfOptions?: KdfPolicyOptions,
): {
  readonly header: BackupOuterHeader
  readonly headerDigest: Uint8Array
  readonly streamOffset: number
} {
  if (backupBytes.length < BACKUP_MAGIC.length + 4) {
    throw new VaultError('BACKUP_TRUNCATED', 'Backup file is truncated or incomplete.')
  }
  const magic = backupBytes.subarray(0, BACKUP_MAGIC.length)
  if (!bytesEqual(magic, BACKUP_MAGIC)) {
    throw new VaultError('BACKUP_CORRUPT', 'File is not a valid MrBuck encrypted backup.')
  }

  const headerLength = readUint32BE(backupBytes, BACKUP_MAGIC.length)
  if (headerLength === 0 || headerLength > MAX_BACKUP_HEADER_BYTES) {
    throw new VaultError('BACKUP_CORRUPT', 'Backup header length is invalid.')
  }

  const headerStart = BACKUP_MAGIC.length + 4
  const headerEnd = headerStart + headerLength
  if (headerEnd > backupBytes.length) {
    throw new VaultError('BACKUP_TRUNCATED', 'Backup file header is truncated.')
  }

  const headerBytes = backupBytes.subarray(headerStart, headerEnd)
  let parsed: unknown
  try {
    parsed = JSON.parse(UTF8_DECODER.decode(headerBytes))
  } catch (error) {
    throw new VaultError('BACKUP_CORRUPT', 'Backup header JSON is corrupted.', { cause: error })
  }

  if (parsed === null || typeof parsed !== 'object') {
    throw new VaultError('BACKUP_CORRUPT', 'Backup header structure is invalid.')
  }

  const header = parsed as Partial<BackupOuterHeader>
  if (header.formatVersion !== BACKUP_FORMAT_VERSION) {
    throw new VaultError(
      'BACKUP_UNSUPPORTED_VERSION',
      `Unsupported backup format version: ${String(header.formatVersion)}`,
    )
  }
  if (
    typeof header.backupId !== 'string' ||
    typeof header.vaultId !== 'string' ||
    typeof header.schemaVersion !== 'number' ||
    typeof header.createdAt !== 'string' ||
    typeof header.chunkSize !== 'number' ||
    header.chunkSize < 1024 ||
    header.chunkSize > MAX_BACKUP_CHUNK_SIZE ||
    typeof header.streamHeaderB64 !== 'string' ||
    !header.wrappers ||
    !header.wrappers.passphrase ||
    !header.wrappers.recovery
  ) {
    throw new VaultError('BACKUP_CORRUPT', 'Backup header is missing required fields.')
  }

  // Anti-DoS check on Argon2id parameters BEFORE deriving any key
  assertSafeKdfParams(header.wrappers.passphrase.kdf, kdfOptions)

  const headerDigest = crypto.blake2b(backupBytes.subarray(0, headerEnd), 32)
  return {
    header: header as BackupOuterHeader,
    headerDigest,
    streamOffset: headerEnd,
  }
}

function validateInnerPayload(
  crypto: CryptoEngine,
  raw: unknown,
  outerHeader: BackupOuterHeader,
): BackupInnerPayload {
  if (raw === null || typeof raw !== 'object') {
    throw new VaultError('BACKUP_CORRUPT', 'Decrypted backup payload is malformed.')
  }
  const obj = raw as Record<string, unknown>
  for (const forbidden of FORBIDDEN_PAIRING_KEYS) {
    if (forbidden in obj) {
      throw new VaultError(
        'BACKUP_PAIRING_FORBIDDEN',
        'Backup contains forbidden device pairing credentials and was rejected.',
      )
    }
  }

  const manifest = obj.manifest as Partial<BackupInnerManifest> | undefined
  if (!manifest || typeof manifest !== 'object') {
    throw new VaultError('BACKUP_CORRUPT', 'Backup manifest is missing.')
  }
  if (
    manifest.formatVersion !== BACKUP_FORMAT_VERSION ||
    manifest.vaultId !== outerHeader.vaultId ||
    manifest.schemaVersion !== outerHeader.schemaVersion ||
    manifest.pairingCredentialsIncluded !== false ||
    typeof manifest.totalRecords !== 'number' ||
    typeof manifest.contentDigestHex !== 'string' ||
    !manifest.countsByCollection
  ) {
    throw new VaultError('BACKUP_CORRUPT', 'Backup manifest failed integrity verification.')
  }

  if (
    typeof obj.inactivityTimeoutMs !== 'number' ||
    !Number.isInteger(obj.inactivityTimeoutMs) ||
    obj.inactivityTimeoutMs < MIN_INACTIVITY_TIMEOUT_MS ||
    obj.inactivityTimeoutMs > MAX_INACTIVITY_TIMEOUT_MS
  ) {
    throw new VaultError('BACKUP_CORRUPT', 'Backup inactivity timeout is out of safe bounds.')
  }
  if (typeof obj.backupRecoveryPublicKeyB64 !== 'string') {
    throw new VaultError('BACKUP_CORRUPT', 'Backup recovery public key is missing.')
  }
  if (!Array.isArray(obj.records)) {
    throw new VaultError('BACKUP_CORRUPT', 'Backup records list is invalid.')
  }

  const records = obj.records as BackupPlaintextRecord[]
  if (records.length !== manifest.totalRecords) {
    throw new VaultError('BACKUP_CORRUPT', 'Backup record count does not match manifest.')
  }

  const actualCounts = createEmptyCollectionCounts()
  const seenKeys = new Set<string>()
  for (const rec of records) {
    if (
      rec === null ||
      typeof rec !== 'object' ||
      typeof rec.collection !== 'string' ||
      !COLLECTION_SET.has(rec.collection) ||
      typeof rec.id !== 'string' ||
      rec.id.length === 0 ||
      typeof rec.schemaVersion !== 'number' ||
      typeof rec.recordVersion !== 'number' ||
      typeof rec.updatedAt !== 'string' ||
      rec.payload === null ||
      typeof rec.payload !== 'object' ||
      Array.isArray(rec.payload)
    ) {
      throw new VaultError('BACKUP_CORRUPT', 'Backup contains an invalid or unsupported record.')
    }
    const key = `${rec.collection}:${rec.id}`
    if (seenKeys.has(key)) {
      throw new VaultError('BACKUP_CORRUPT', 'Backup contains duplicate record identities.')
    }
    seenKeys.add(key)
    actualCounts[rec.collection] += 1
  }

  for (const col of VAULT_COLLECTIONS) {
    if (actualCounts[col] !== manifest.countsByCollection[col]) {
      throw new VaultError(
        'BACKUP_CORRUPT',
        `Backup count mismatch for collection "${col}".`,
      )
    }
  }

  const actualDigest = computeRecordsContentDigestHex(crypto, records)
  if (actualDigest !== manifest.contentDigestHex) {
    throw new VaultError('BACKUP_CORRUPT', 'Backup content digest mismatch.')
  }

  return {
    manifest: manifest as BackupInnerManifest,
    inactivityTimeoutMs: obj.inactivityTimeoutMs,
    backupRecoveryPublicKeyB64: obj.backupRecoveryPublicKeyB64,
    records,
  }
}

export function decodeEncryptedBackup(
  crypto: CryptoEngine,
  backupBytes: Uint8Array,
  credential:
    | { readonly kind: 'passphrase'; readonly passphrase: string }
    | { readonly kind: 'recovery-key'; readonly recoveryKeyBytes: Uint8Array },
  kdfOptions?: KdfPolicyOptions,
): { readonly header: BackupOuterHeader; readonly payload: BackupInnerPayload } {
  const { header, headerDigest, streamOffset } = parseBackupOuterHeader(
    crypto,
    backupBytes,
    kdfOptions,
  )

  const headerCore = {
    formatVersion: header.formatVersion,
    backupId: header.backupId,
    vaultId: header.vaultId,
    schemaVersion: header.schemaVersion,
    createdAt: header.createdAt,
    chunkSize: header.chunkSize,
    streamHeaderB64: header.streamHeaderB64,
  } as const

  let backupKey: Uint8Array | null = null
  try {
    if (credential.kind === 'passphrase') {
      const salt = crypto.fromBase64(header.wrappers.passphrase.saltB64)
      const passphraseSeed = crypto.deriveArgon2id(
        credential.passphrase,
        salt,
        32,
        header.wrappers.passphrase.kdf,
      )
      const kp = derivePassphraseBackupKeyPair(crypto, passphraseSeed, salt)
      crypto.memzero(passphraseSeed)
      try {
        backupKey = crypto.unsealWithAad(
          {
            ephemeralPublicKey: crypto.fromBase64(header.wrappers.passphrase.ephemeralPublicKeyB64),
            nonce: crypto.fromBase64(header.wrappers.passphrase.nonceB64),
            ciphertext: crypto.fromBase64(header.wrappers.passphrase.ciphertextB64),
          },
          kp,
          buildWrapperAad(headerCore, 'passphrase'),
        )
      } finally {
        crypto.memzero(kp.privateKey)
      }
    } else {
      const kp = deriveRecoveryBackupKeyPair(crypto, credential.recoveryKeyBytes, header.vaultId)
      try {
        backupKey = crypto.unsealWithAad(
          {
            ephemeralPublicKey: crypto.fromBase64(header.wrappers.recovery.ephemeralPublicKeyB64),
            nonce: crypto.fromBase64(header.wrappers.recovery.nonceB64),
            ciphertext: crypto.fromBase64(header.wrappers.recovery.ciphertextB64),
          },
          kp,
          buildWrapperAad(headerCore, 'recovery'),
        )
      } finally {
        crypto.memzero(kp.privateKey)
      }
    }

    const streamHeader = crypto.fromBase64(header.streamHeaderB64)
    const pullSession = crypto.createSecretStreamPull(streamHeader, backupKey)

    const plaintextChunks: Uint8Array[] = []
    let totalPlaintextBytes = 0
    let cursor = streamOffset
    let chunkIndex = 0
    let sawFinal = false

    try {
      while (cursor < backupBytes.length) {
        if (sawFinal) {
          throw new VaultError(
            'BACKUP_CORRUPT',
            'Backup file contains unexpected trailing data after final chunk.',
          )
        }
        const frameLen = readUint32BE(backupBytes, cursor)
        cursor += 4
        if (frameLen === 0 || cursor + frameLen > backupBytes.length) {
          throw new VaultError('BACKUP_TRUNCATED', 'Backup stream frame is truncated.')
        }
        const frameBytes = backupBytes.subarray(cursor, cursor + frameLen)
        cursor += frameLen

        const aad = buildChunkAad(crypto, headerDigest, chunkIndex)
        const { message, isFinal } = pullSession.pull(frameBytes, aad)
        totalPlaintextBytes += message.length
        if (totalPlaintextBytes > MAX_BACKUP_PLAINTEXT_BYTES) {
          throw new VaultError('BACKUP_CORRUPT', 'Backup payload exceeds maximum permitted size.')
        }
        plaintextChunks.push(message)
        chunkIndex += 1
        if (isFinal) sawFinal = true
      }
    } finally {
      pullSession.dispose()
    }

    if (!sawFinal || chunkIndex === 0) {
      throw new VaultError(
        'BACKUP_TRUNCATED',
        'Backup file ended before the authenticated final marker.',
      )
    }

    const combinedPlaintext = concatBytes(plaintextChunks)
    for (const chunk of plaintextChunks) crypto.memzero(chunk)

    let parsedInner: unknown
    try {
      parsedInner = JSON.parse(UTF8_DECODER.decode(combinedPlaintext))
    } catch (error) {
      throw new VaultError('BACKUP_CORRUPT', 'Decrypted backup payload is not valid JSON.', {
        cause: error,
      })
    } finally {
      crypto.memzero(combinedPlaintext)
    }

    const payload = validateInnerPayload(crypto, parsedInner, header)
    return { header, payload }
  } finally {
    crypto.memzero(headerDigest)
    if (backupKey) crypto.memzero(backupKey)
  }
}
