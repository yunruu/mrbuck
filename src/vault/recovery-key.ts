import type { CryptoEngine } from '../ports/crypto.ts'
import { VaultError } from './types.ts'

const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const RECOVERY_SECRET_BYTES = 32
const RECOVERY_CHECKSUM_BYTES = 2
const RECOVERY_TOTAL_BYTES = RECOVERY_SECRET_BYTES + RECOVERY_CHECKSUM_BYTES
const CHECKSUM_DOMAIN = new TextEncoder().encode('mrbuck:recovery-key-checksum:v1')

const CROCKFORD_DECODE_MAP = new Map<string, number>()
for (let i = 0; i < CROCKFORD_ALPHABET.length; i++) {
  const ch = CROCKFORD_ALPHABET[i]
  if (ch !== undefined) {
    CROCKFORD_DECODE_MAP.set(ch, i)
  }
}
// Crockford Base32 typo normalisation
CROCKFORD_DECODE_MAP.set('O', 0)
CROCKFORD_DECODE_MAP.set('I', 1)
CROCKFORD_DECODE_MAP.set('L', 1)

function encodeCrockfordBase32(bytes: Uint8Array): string {
  let bits = 0
  let value = 0
  let output = ''

  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i]
    if (byte === undefined) continue
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      bits -= 5
      const index = (value >>> bits) & 0x1f
      output += CROCKFORD_ALPHABET[index] ?? ''
    }
  }

  if (bits > 0) {
    const index = (value << (5 - bits)) & 0x1f
    output += CROCKFORD_ALPHABET[index] ?? ''
  }

  return output
}

function decodeCrockfordBase32(cleaned: string, expectedBytes: number): Uint8Array {
  const expectedChars = Math.ceil((expectedBytes * 8) / 5)
  if (cleaned.length !== expectedChars) {
    throw new VaultError(
      'INVALID_RECOVERY_KEY',
      'Recovery key length is invalid. Check all groups and try again.',
    )
  }

  const out = new Uint8Array(expectedBytes)
  let bits = 0
  let value = 0
  let outIndex = 0

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i]
    if (ch === undefined) continue
    const decoded = CROCKFORD_DECODE_MAP.get(ch)
    if (decoded === undefined) {
      throw new VaultError(
        'INVALID_RECOVERY_KEY',
        'Recovery key contains an invalid character.',
      )
    }
    value = (value << 5) | decoded
    bits += 5
    if (bits >= 8) {
      bits -= 8
      if (outIndex < expectedBytes) {
        out[outIndex++] = (value >>> bits) & 0xff
      }
    }
  }

  // Remaining padding bits must be zero
  if (bits > 0 && (value & ((1 << bits) - 1)) !== 0) {
    throw new VaultError(
      'INVALID_RECOVERY_KEY',
      'Recovery key checksum or padding is invalid.',
    )
  }

  return out
}

function computeChecksum(crypto: CryptoEngine, secret: Uint8Array): Uint8Array {
  const input = new Uint8Array(CHECKSUM_DOMAIN.length + secret.length)
  input.set(CHECKSUM_DOMAIN, 0)
  input.set(secret, CHECKSUM_DOMAIN.length)
  const digest = crypto.blake2b(input, 16)
  const checksum = digest.slice(0, RECOVERY_CHECKSUM_BYTES)
  crypto.memzero(input)
  crypto.memzero(digest)
  return checksum
}

export function formatRecoveryKey(crypto: CryptoEngine, secret: Uint8Array): string {
  if (secret.length !== RECOVERY_SECRET_BYTES) {
    throw new VaultError('INVALID_RECOVERY_KEY', 'Recovery secret must be 32 bytes.')
  }
  const checksum = computeChecksum(crypto, secret)
  const combined = new Uint8Array(RECOVERY_TOTAL_BYTES)
  combined.set(secret, 0)
  combined.set(checksum, RECOVERY_SECRET_BYTES)
  const raw = encodeCrockfordBase32(combined)
  crypto.memzero(combined)
  crypto.memzero(checksum)

  const groups: string[] = []
  for (let i = 0; i < raw.length; i += 5) {
    groups.push(raw.slice(i, i + 5))
  }
  return groups.join('-')
}

export function generateRecoveryKey(crypto: CryptoEngine): {
  readonly formatted: string
  readonly bytes: Uint8Array
} {
  const bytes = crypto.randomBytes(RECOVERY_SECRET_BYTES)
  const formatted = formatRecoveryKey(crypto, bytes)
  return { formatted, bytes }
}

export function parseRecoveryKey(crypto: CryptoEngine, input: string): Uint8Array {
  const cleaned = input.trim().toUpperCase().replace(/[\s-]+/g, '')
  if (cleaned.length === 0) {
    throw new VaultError('INVALID_RECOVERY_KEY', 'Recovery key is required.')
  }

  const combined = decodeCrockfordBase32(cleaned, RECOVERY_TOTAL_BYTES)
  const secret = combined.slice(0, RECOVERY_SECRET_BYTES)
  const providedChecksum = combined.slice(RECOVERY_SECRET_BYTES)
  const expectedChecksum = computeChecksum(crypto, secret)

  const valid = crypto.constantTimeEqual(providedChecksum, expectedChecksum)
  crypto.memzero(combined)
  crypto.memzero(providedChecksum)
  crypto.memzero(expectedChecksum)

  if (!valid) {
    crypto.memzero(secret)
    throw new VaultError(
      'INVALID_RECOVERY_KEY',
      'Recovery key checksum failed. Check for a mistyped character.',
    )
  }

  return secret
}

export function isValidRecoveryKeyFormat(crypto: CryptoEngine, input: string): boolean {
  try {
    const bytes = parseRecoveryKey(crypto, input)
    crypto.memzero(bytes)
    return true
  } catch {
    return false
  }
}
