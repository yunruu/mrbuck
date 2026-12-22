import sodium from 'libsodium-wrappers-sumo'
import type {
  Argon2idParams,
  CryptoEngine,
  SealedBoxCiphertext,
  SecretStreamPullResult,
  SecretStreamPullSession,
  SecretStreamPushSession,
  X25519KeyPair,
} from '../../ports/crypto.ts'
import { VaultError } from '../../vault/types.ts'

const UTF8_ENCODER = new TextEncoder()
const SEAL_KDF_CONTEXT = UTF8_ENCODER.encode('mrbuck:x25519-seal-kdf:v1')

function isAllZero(bytes: Uint8Array): boolean {
  let acc = 0
  for (let i = 0; i < bytes.length; i++) {
    acc |= bytes[i] ?? 0
  }
  return acc === 0
}

export class LibsodiumCryptoEngine implements CryptoEngine {
  private ready = false

  async init(): Promise<void> {
    if (this.ready) return
    await sodium.ready
    this.ready = true
  }

  private assertReady(): void {
    if (!this.ready) {
      throw new Error('LibsodiumCryptoEngine.init() must be awaited before cryptographic operations.')
    }
  }

  randomBytes(length: number): Uint8Array {
    this.assertReady()
    return sodium.randombytes_buf(length)
  }

  randomUuid(): string {
    this.assertReady()
    const bytes = sodium.randombytes_buf(16)
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
    const hex = sodium.to_hex(bytes)
    sodium.memzero(bytes)
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`
  }

  memzero(buffer: Uint8Array): void {
    if (buffer.length === 0) return
    if (this.ready) {
      sodium.memzero(buffer)
    } else {
      buffer.fill(0)
    }
  }

  constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
    this.assertReady()
    if (a.length !== b.length) return false
    return sodium.memcmp(a, b)
  }

  deriveArgon2id(
    passphrase: string,
    salt: Uint8Array,
    outputLength: number,
    params: Argon2idParams,
  ): Uint8Array {
    this.assertReady()
    if (salt.length !== sodium.crypto_pwhash_SALTBYTES) {
      throw new VaultError(
        'INVALID_KDF_PARAMS',
        `Argon2id salt must be ${sodium.crypto_pwhash_SALTBYTES} bytes.`,
      )
    }
    const passwordBytes = UTF8_ENCODER.encode(passphrase)
    try {
      return sodium.crypto_pwhash(
        outputLength,
        passwordBytes,
        salt,
        params.opsLimit,
        params.memLimitBytes,
        sodium.crypto_pwhash_ALG_ARGON2ID13,
      )
    } finally {
      sodium.memzero(passwordBytes)
    }
  }

  blake2b(data: Uint8Array, outputLength: number, key?: Uint8Array): Uint8Array {
    this.assertReady()
    return sodium.crypto_generichash(outputLength, data, key ?? null)
  }

  deriveSubkey(
    inputKeyMaterial: Uint8Array,
    salt: Uint8Array,
    info: string,
    outputLength: number,
  ): Uint8Array {
    this.assertReady()
    // Two-step BLAKE2b extract-then-expand (keyed BLAKE2b PRF); normalise any salt length into a 32-byte key.
    const extractKey =
      salt.length >= 16 && salt.length <= 64
        ? salt
        : sodium.crypto_generichash(32, salt, null)
    const prk = sodium.crypto_generichash(32, inputKeyMaterial, extractKey)
    const infoBytes = UTF8_ENCODER.encode(info)
    const expandInput = new Uint8Array(salt.length + 1 + infoBytes.length)
    expandInput.set(salt, 0)
    expandInput[salt.length] = 0x01
    expandInput.set(infoBytes, salt.length + 1)
    try {
      return sodium.crypto_generichash(outputLength, expandInput, prk)
    } finally {
      if (extractKey !== salt) sodium.memzero(extractKey)
      sodium.memzero(prk)
      sodium.memzero(expandInput)
    }
  }

  aeadEncrypt(
    plaintext: Uint8Array,
    aad: Uint8Array,
    nonce: Uint8Array,
    key: Uint8Array,
  ): Uint8Array {
    this.assertReady()
    if (nonce.length !== sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES) {
      throw new Error('XChaCha20-Poly1305 nonce must be 24 bytes.')
    }
    if (key.length !== sodium.crypto_aead_xchacha20poly1305_ietf_KEYBYTES) {
      throw new Error('XChaCha20-Poly1305 key must be 32 bytes.')
    }
    return sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
      plaintext,
      aad,
      null,
      nonce,
      key,
    )
  }

  aeadDecrypt(
    ciphertext: Uint8Array,
    aad: Uint8Array,
    nonce: Uint8Array,
    key: Uint8Array,
  ): Uint8Array {
    this.assertReady()
    if (nonce.length !== sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES) {
      throw new VaultError('INVALID_CREDENTIALS', 'Invalid ciphertext nonce length.')
    }
    if (key.length !== sodium.crypto_aead_xchacha20poly1305_ietf_KEYBYTES) {
      throw new VaultError('INVALID_CREDENTIALS', 'Invalid decryption key length.')
    }
    try {
      return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
        null,
        ciphertext,
        aad,
        nonce,
        key,
      )
    } catch (error) {
      throw new VaultError(
        'INVALID_CREDENTIALS',
        'Authenticated decryption failed.',
        { cause: error },
      )
    }
  }

  deriveX25519KeyPair(seed32: Uint8Array): X25519KeyPair {
    this.assertReady()
    if (seed32.length !== 32) {
      throw new Error('X25519 seed must be 32 bytes.')
    }
    const pair = sodium.crypto_box_seed_keypair(seed32)
    return {
      publicKey: pair.publicKey,
      privateKey: pair.privateKey,
    }
  }

  private deriveSealKey(
    sharedSecret: Uint8Array,
    ephemeralPublicKey: Uint8Array,
    recipientPublicKey: Uint8Array,
  ): Uint8Array {
    const transcript = new Uint8Array(
      SEAL_KDF_CONTEXT.length + ephemeralPublicKey.length + recipientPublicKey.length,
    )
    transcript.set(SEAL_KDF_CONTEXT, 0)
    transcript.set(ephemeralPublicKey, SEAL_KDF_CONTEXT.length)
    transcript.set(recipientPublicKey, SEAL_KDF_CONTEXT.length + ephemeralPublicKey.length)
    try {
      return sodium.crypto_generichash(32, transcript, sharedSecret)
    } finally {
      sodium.memzero(transcript)
    }
  }

  sealWithAad(
    plaintext: Uint8Array,
    recipientPublicKey: Uint8Array,
    aad: Uint8Array,
  ): SealedBoxCiphertext {
    this.assertReady()
    if (recipientPublicKey.length !== sodium.crypto_box_PUBLICKEYBYTES) {
      throw new VaultError('BACKUP_CORRUPT', 'Invalid recipient public key length.')
    }
    const ephemeral = sodium.crypto_box_keypair()
    let shared: Uint8Array | null = null
    let wrapKey: Uint8Array | null = null
    try {
      shared = sodium.crypto_scalarmult(ephemeral.privateKey, recipientPublicKey)
      if (shared.length !== 32 || isAllZero(shared)) {
        throw new VaultError('BACKUP_CORRUPT', 'Invalid X25519 shared secret.')
      }
      wrapKey = this.deriveSealKey(shared, ephemeral.publicKey, recipientPublicKey)
      const nonce = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES)
      const ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
        plaintext,
        aad,
        null,
        nonce,
        wrapKey,
      )
      return {
        ephemeralPublicKey: ephemeral.publicKey,
        nonce,
        ciphertext,
      }
    } finally {
      sodium.memzero(ephemeral.privateKey)
      if (shared) sodium.memzero(shared)
      if (wrapKey) sodium.memzero(wrapKey)
    }
  }

  unsealWithAad(
    sealed: SealedBoxCiphertext,
    recipientKeyPair: X25519KeyPair,
    aad: Uint8Array,
  ): Uint8Array {
    this.assertReady()
    if (sealed.ephemeralPublicKey.length !== sodium.crypto_box_PUBLICKEYBYTES) {
      throw new VaultError('BACKUP_CORRUPT', 'Invalid ephemeral public key length.')
    }
    let shared: Uint8Array | null = null
    let wrapKey: Uint8Array | null = null
    try {
      shared = sodium.crypto_scalarmult(recipientKeyPair.privateKey, sealed.ephemeralPublicKey)
      if (shared.length !== 32 || isAllZero(shared)) {
        throw new VaultError('INVALID_CREDENTIALS', 'Invalid X25519 key agreement.')
      }
      wrapKey = this.deriveSealKey(shared, sealed.ephemeralPublicKey, recipientKeyPair.publicKey)
      return this.aeadDecrypt(sealed.ciphertext, aad, sealed.nonce, wrapKey)
    } catch (error) {
      if (error instanceof VaultError) throw error
      throw new VaultError('INVALID_CREDENTIALS', 'Failed to unwrap backup key.', { cause: error })
    } finally {
      if (shared) sodium.memzero(shared)
      if (wrapKey) sodium.memzero(wrapKey)
    }
  }

  createSecretStreamPush(key: Uint8Array): SecretStreamPushSession {
    this.assertReady()
    const { state, header } = sodium.crypto_secretstream_xchacha20poly1305_init_push(key)
    let finalized = false

    return {
      header,
      push(chunk: Uint8Array, aad: Uint8Array | null, isFinal: boolean): Uint8Array {
        if (finalized) {
          throw new Error('Cannot push to a finalized secretstream.')
        }
        const tag = isFinal
          ? sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL
          : sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE
        if (isFinal) finalized = true
        return sodium.crypto_secretstream_xchacha20poly1305_push(state, chunk, aad, tag)
      },
      dispose(): void {
        finalized = true
      },
    }
  }

  createSecretStreamPull(header: Uint8Array, key: Uint8Array): SecretStreamPullSession {
    this.assertReady()
    if (header.length !== sodium.crypto_secretstream_xchacha20poly1305_HEADERBYTES) {
      throw new VaultError('BACKUP_CORRUPT', 'Invalid encrypted stream header length.')
    }
    const state = sodium.crypto_secretstream_xchacha20poly1305_init_pull(header, key)
    let finalized = false

    return {
      pull(ciphertext: Uint8Array, aad: Uint8Array | null): SecretStreamPullResult {
        if (finalized) {
          throw new VaultError('BACKUP_CORRUPT', 'Unexpected data after final backup chunk.')
        }
        let result: { message: Uint8Array; tag: number } | false
        try {
          result = sodium.crypto_secretstream_xchacha20poly1305_pull(
            state,
            ciphertext,
            aad,
            'uint8array',
          )
        } catch (error) {
          throw new VaultError(
            'BACKUP_CORRUPT',
            'Backup stream chunk failed authentication.',
            { cause: error },
          )
        }
        if (!result) {
          throw new VaultError('BACKUP_CORRUPT', 'Backup stream chunk failed authentication.')
        }
        const isFinal = result.tag === sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL
        if (isFinal) finalized = true
        return {
          message: result.message,
          isFinal,
        }
      },
      dispose(): void {
        finalized = true
      },
    }
  }

  toBase64(bytes: Uint8Array): string {
    this.assertReady()
    return sodium.to_base64(bytes, sodium.base64_variants.URLSAFE_NO_PADDING)
  }

  fromBase64(encoded: string): Uint8Array {
    this.assertReady()
    try {
      return sodium.from_base64(encoded, sodium.base64_variants.URLSAFE_NO_PADDING)
    } catch (error) {
      throw new VaultError('BACKUP_CORRUPT', 'Invalid base64 encoding.', { cause: error })
    }
  }

  toHex(bytes: Uint8Array): string {
    this.assertReady()
    return sodium.to_hex(bytes)
  }

  fromHex(encoded: string): Uint8Array {
    this.assertReady()
    try {
      return sodium.from_hex(encoded)
    } catch (error) {
      throw new VaultError('BACKUP_CORRUPT', 'Invalid hex encoding.', { cause: error })
    }
  }
}
