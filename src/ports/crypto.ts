export interface Argon2idParams {
  readonly algorithm: 'argon2id13'
  readonly opsLimit: number
  readonly memLimitBytes: number
}

export interface X25519KeyPair {
  readonly publicKey: Uint8Array
  readonly privateKey: Uint8Array
}

export interface SealedBoxCiphertext {
  readonly ephemeralPublicKey: Uint8Array
  readonly nonce: Uint8Array
  readonly ciphertext: Uint8Array
}

export interface SecretStreamPushSession {
  readonly header: Uint8Array
  push(chunk: Uint8Array, aad: Uint8Array | null, isFinal: boolean): Uint8Array
  dispose(): void
}

export interface SecretStreamPullResult {
  readonly message: Uint8Array
  readonly isFinal: boolean
}

export interface SecretStreamPullSession {
  pull(ciphertext: Uint8Array, aad: Uint8Array | null): SecretStreamPullResult
  dispose(): void
}

export interface CryptoEngine {
  init(): Promise<void>
  randomBytes(length: number): Uint8Array
  randomUuid(): string
  memzero(buffer: Uint8Array): void
  constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean

  deriveArgon2id(
    passphrase: string,
    salt: Uint8Array,
    outputLength: number,
    params: Argon2idParams,
  ): Uint8Array

  blake2b(data: Uint8Array, outputLength: number, key?: Uint8Array): Uint8Array

  deriveSubkey(
    inputKeyMaterial: Uint8Array,
    salt: Uint8Array,
    info: string,
    outputLength: number,
  ): Uint8Array

  aeadEncrypt(
    plaintext: Uint8Array,
    aad: Uint8Array,
    nonce: Uint8Array,
    key: Uint8Array,
  ): Uint8Array

  aeadDecrypt(
    ciphertext: Uint8Array,
    aad: Uint8Array,
    nonce: Uint8Array,
    key: Uint8Array,
  ): Uint8Array

  deriveX25519KeyPair(seed32: Uint8Array): X25519KeyPair

  sealWithAad(
    plaintext: Uint8Array,
    recipientPublicKey: Uint8Array,
    aad: Uint8Array,
  ): SealedBoxCiphertext

  unsealWithAad(
    sealed: SealedBoxCiphertext,
    recipientKeyPair: X25519KeyPair,
    aad: Uint8Array,
  ): Uint8Array

  createSecretStreamPush(key: Uint8Array): SecretStreamPushSession
  createSecretStreamPull(header: Uint8Array, key: Uint8Array): SecretStreamPullSession

  toBase64(bytes: Uint8Array): string
  fromBase64(encoded: string): Uint8Array
  toHex(bytes: Uint8Array): string
  fromHex(encoded: string): Uint8Array
}
