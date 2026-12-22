import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  ARGON2ID_CALIBRATION_TIERS,
  LibsodiumCryptoEngine,
  MAX_ALLOWED_ARGON2ID_MEM_BYTES,
  MIN_PRODUCTION_ARGON2ID_MEM_BYTES,
  VaultError,
  assertSafeKdfParams,
  calibrateArgon2id,
  generateRecoveryKey,
  isValidRecoveryKeyFormat,
  parseRecoveryKey,
  type CryptoEngine,
} from '../src/index.ts'

describe('Phase 2 cryptography, recovery key, KDF policy, and portability', () => {
  let crypto: LibsodiumCryptoEngine

  beforeAll(async () => {
    crypto = new LibsodiumCryptoEngine()
    await crypto.init()
  })

  it('encrypts and decrypts with XChaCha20-Poly1305 AEAD and rejects AAD/ciphertext tampering', () => {
    const key = crypto.randomBytes(32)
    const nonce = crypto.randomBytes(24)
    const aad = new TextEncoder().encode('mrbuck:rec:v1|vault-1|transaction|tx-1|1|1')
    const plaintext = new TextEncoder().encode('{"merchant":"Kopi stall","amountMinor":-350}')

    const ct = crypto.aeadEncrypt(plaintext, aad, nonce, key)
    expect(new TextDecoder('utf-8', { fatal: false }).decode(ct)).not.toContain('Kopi stall')

    const pt = crypto.aeadDecrypt(ct, aad, nonce, key)
    expect(pt).toEqual(plaintext)

    // Tampered AAD
    const badAad = new TextEncoder().encode('mrbuck:rec:v1|vault-1|transaction|tx-2|1|1')
    expect(() => crypto.aeadDecrypt(ct, badAad, nonce, key)).toThrow(VaultError)

    // Tampered ciphertext byte
    const tampered = new Uint8Array(ct)
    tampered[0] = (tampered[0] ?? 0) ^ 0x01
    expect(() => crypto.aeadDecrypt(tampered, aad, nonce, key)).toThrow(VaultError)

    // Wrong key
    const wrongKey = crypto.randomBytes(32)
    expect(() => crypto.aeadDecrypt(ct, aad, nonce, wrongKey)).toThrow(VaultError)
  })

  it('seals and unseals keys via X25519 + AAD and rejects tampered AAD or wrong keypair', () => {
    const seed = crypto.randomBytes(32)
    const kp = crypto.deriveX25519KeyPair(seed)
    const wrongKp = crypto.deriveX25519KeyPair(crypto.randomBytes(32))
    const secret = crypto.randomBytes(32)
    const aad = new TextEncoder().encode('mrbuck:backup-wrapper:v1|header-binding')

    const sealed = crypto.sealWithAad(secret, kp.publicKey, aad)
    const unsealed = crypto.unsealWithAad(sealed, kp, aad)
    expect(unsealed).toEqual(secret)

    expect(() => crypto.unsealWithAad(sealed, wrongKp, aad)).toThrow(VaultError)
    expect(() =>
      crypto.unsealWithAad(sealed, kp, new TextEncoder().encode('mrbuck:backup-wrapper:v1|tampered')),
    ).toThrow(VaultError)
  })

  it('streams authenticated chunks with secretstream and rejects corruption or extra chunks', () => {
    const key = crypto.randomBytes(32)
    const push = crypto.createSecretStreamPush(key)
    const aad0 = new TextEncoder().encode('chunk-0')
    const aad1 = new TextEncoder().encode('chunk-1')
    const c0 = push.push(new TextEncoder().encode('first-chunk'), aad0, false)
    const c1 = push.push(new TextEncoder().encode('final-chunk'), aad1, true)
    push.dispose()

    const pull = crypto.createSecretStreamPull(push.header, key)
    const p0 = pull.pull(c0, aad0)
    expect(p0.isFinal).toBe(false)
    expect(new TextDecoder().decode(p0.message)).toBe('first-chunk')

    const p1 = pull.pull(c1, aad1)
    expect(p1.isFinal).toBe(true)
    expect(new TextDecoder().decode(p1.message)).toBe('final-chunk')

    // Rejects any extra pull after TAG_FINAL
    expect(() => pull.pull(c1, aad1)).toThrow(VaultError)
    pull.dispose()

    // Rejects swapped chunk order
    const badPull = crypto.createSecretStreamPull(push.header, key)
    expect(() => badPull.pull(c1, aad1)).toThrow(VaultError)
    badPull.dispose()
  })

  it('generates checksummed Crockford Base32 recovery keys, normalises typos, and catches single-char errors', () => {
    const generated = generateRecoveryKey(crypto)
    expect(generated.bytes.length).toBe(32)
    expect(generated.formatted.split('-').length).toBe(11)
    expect(isValidRecoveryKeyFormat(crypto, generated.formatted)).toBe(true)

    // Lowercase, spaces, and Crockford O->0 / I,L->1 normalisation
    const lowercaseSpaced = generated.formatted.toLowerCase().replace(/-/g, ' ')
    expect(parseRecoveryKey(crypto, lowercaseSpaced)).toEqual(generated.bytes)

    // Corrupt a single character and verify checksum rejection
    const chars = generated.formatted.split('')
    const targetIdx = chars.findIndex((c) => c !== '-')
    const original = chars[targetIdx]
    chars[targetIdx] = original === '0' ? '1' : '0'
    const corrupted = chars.join('')
    expect(isValidRecoveryKeyFormat(crypto, corrupted)).toBe(false)
    expect(() => parseRecoveryKey(crypto, corrupted)).toThrow(VaultError)
  })

  it('enforces OWASP Argon2id floor, anti-DoS upper bounds, and OOM tier fallback', () => {
    // Rejects below OWASP minimum
    expect(() =>
      assertSafeKdfParams({
        algorithm: 'argon2id13',
        memLimitBytes: MIN_PRODUCTION_ARGON2ID_MEM_BYTES - 1024,
        opsLimit: 2,
      }),
    ).toThrow(VaultError)
    expect(() =>
      assertSafeKdfParams({
        algorithm: 'argon2id13',
        memLimitBytes: MIN_PRODUCTION_ARGON2ID_MEM_BYTES,
        opsLimit: 1,
      }),
    ).toThrow(VaultError)

    // Rejects hostile DoS memory / ops bounds
    expect(() =>
      assertSafeKdfParams({
        algorithm: 'argon2id13',
        memLimitBytes: MAX_ALLOWED_ARGON2ID_MEM_BYTES + 1,
        opsLimit: 2,
      }),
    ).toThrow(VaultError)
    expect(() =>
      assertSafeKdfParams({
        algorithm: 'argon2id13',
        memLimitBytes: MIN_PRODUCTION_ARGON2ID_MEM_BYTES,
        opsLimit: 50,
      }),
    ).toThrow(VaultError)

    // OOM fallback during calibration falls back cleanly to lower OWASP-safe tier
    let attempts = 0
    const oomSimCrypto = new Proxy(crypto as CryptoEngine, {
      get(target, prop) {
        if (prop === 'deriveArgon2id') {
          return (...args: Parameters<CryptoEngine['deriveArgon2id']>) => {
            attempts += 1
            if (attempts === 1) {
              throw new RangeError('WebAssembly.Memory(): could not allocate memory')
            }
            return target.deriveArgon2id(...args)
          }
        }
        return Reflect.get(target, prop)
      },
    })
    const fallbackRes = calibrateArgon2id(oomSimCrypto, { maxTargetMs: 10_000 })
    expect(fallbackRes.fellBackDueToMemory).toBe(true)
    expect(fallbackRes.tierIndex).toBe(1)
    expect(fallbackRes.params).toEqual(ARGON2ID_CALIBRATION_TIERS[1])

    // Real calibration on this machine (production OWASP-compliant parameters)
    const realCal = calibrateArgon2id(crypto)
    expect(realCal.params.memLimitBytes).toBeGreaterThanOrEqual(MIN_PRODUCTION_ARGON2ID_MEM_BYTES)
    expect(realCal.params.opsLimit).toBeGreaterThanOrEqual(2)
    console.log(
      `[Phase2-Benchmark] Argon2id calibration: tier=${realCal.tierIndex} mem=${Math.round(realCal.params.memLimitBytes / (1024 * 1024))}MiB ops=${realCal.params.opsLimit} elapsed=${realCal.measuredMs.toFixed(1)}ms`,
    )
  })

  it('enforces strict portability: zero browser, DOM, Dexie, or libsodium imports in src/ports or src/vault', () => {
    const forbiddenPatterns = [
      /from\s+['"]dexie['"]/,
      /from\s+['"]libsodium/,
      /\bwindow\b/,
      /\bdocument\b/,
      /\bnavigator\b/,
      /\bindexedDB\b/,
      /\blocalStorage\b/,
      /\bsessionStorage\b/,
    ]
    const dirs = [
      join(process.cwd(), 'src/ports'),
      join(process.cwd(), 'src/vault'),
    ]
    for (const dir of dirs) {
      for (const file of readdirSync(dir)) {
        if (!file.endsWith('.ts')) continue
        const source = readFileSync(join(dir, file), 'utf8')
        for (const pattern of forbiddenPatterns) {
          expect(
            pattern.test(source),
            `Portable file ${dir}/${file} matched forbidden browser/adapter pattern ${pattern}`,
          ).toBe(false)
        }
      }
    }
  })
})
