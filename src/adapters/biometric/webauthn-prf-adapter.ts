import type {
  BiometricAssertRequest,
  BiometricCapability,
  BiometricEnrollRequest,
  BiometricEnrollResult,
  BiometricPrfPort,
} from '../../ports/biometric.ts'
import { VaultError } from '../../vault/types.ts'

interface PrfExtensionOutput {
  readonly enabled?: boolean
  readonly results?: {
    readonly first?: BufferSource
    readonly second?: BufferSource
  }
}

function extractPrfBytes(value: BufferSource | undefined): Uint8Array | null {
  if (!value) return null
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value.slice(0))
  }
  return new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength))
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

function randomChallenge(): ArrayBuffer {
  const buf = new Uint8Array(32)
  crypto.getRandomValues(buf)
  return buf.buffer
}

/**
 * Browser WebAuthn PRF adapter (`SEC-01`).
 * Never trusts a bare biometric prompt: requires a real 32-byte PRF output from the authenticator
 * so `VaultService` can cryptographically unwrap the Vault Encryption Key.
 */
export class WebAuthnPrfAdapter implements BiometricPrfPort {
  async detectCapability(): Promise<BiometricCapability> {
    if (typeof window === 'undefined' || !window.isSecureContext) {
      return {
        available: false,
        prfSupported: false,
        reason: 'Secure context (HTTPS or localhost) is required for WebAuthn.',
      }
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.credentials ||
      typeof PublicKeyCredential === 'undefined'
    ) {
      return {
        available: false,
        prfSupported: false,
        reason: 'WebAuthn PublicKeyCredential API is not supported in this browser.',
      }
    }

    let platformAvailable = false
    try {
      if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
        platformAvailable =
          await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
      }
    } catch {
      platformAvailable = false
    }

    if (!platformAvailable) {
      return {
        available: false,
        prfSupported: false,
        reason: 'No user-verifying platform authenticator (biometric/passkey) is available.',
      }
    }

    // Modern browsers expose getClientCapabilities() (WebAuthn L3) when available
    const pkc = PublicKeyCredential as typeof PublicKeyCredential & {
      getClientCapabilities?: () => Promise<Record<string, boolean>>
    }
    if (typeof pkc.getClientCapabilities === 'function') {
      try {
        const caps = await pkc.getClientCapabilities()
        if (caps['extension:prf'] === false) {
          return {
            available: true,
            prfSupported: false,
            reason: 'This browser does not support the WebAuthn PRF extension.',
          }
        }
      } catch {
        // Fall through to enrollment-time PRF verification
      }
    }

    return {
      available: true,
      prfSupported: true,
      reason: 'Platform authenticator detected; PRF capability will be verified on enrollment.',
    }
  }

  async enrollPrf(request: BiometricEnrollRequest): Promise<BiometricEnrollResult> {
    const capability = await this.detectCapability()
    if (!capability.available || !capability.prfSupported) {
      throw new VaultError('BIOMETRIC_UNAVAILABLE', capability.reason)
    }

    const saltBuf = toArrayBuffer(request.prfSalt)
    const createOptions = {
      publicKey: {
        challenge: randomChallenge(),
        rp: {
          name: request.rpName,
          id: request.rpId,
        },
        user: {
          id: toArrayBuffer(request.userId),
          name: 'mrbuck-local-vault',
          displayName: request.userDisplayName,
        },
        pubKeyCredParams: [
          { type: 'public-key' as const, alg: -7 },
          { type: 'public-key' as const, alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform' as const,
          residentKey: 'preferred' as const,
          userVerification: 'required' as const,
        },
        timeout: 60_000,
        extensions: {
          prf: {
            eval: {
              first: saltBuf,
            },
          },
        } as AuthenticationExtensionsClientInputs,
      },
    }

    let credential: Credential | null
    try {
      credential = await navigator.credentials.create(createOptions)
    } catch (error) {
      throw new VaultError(
        'BIOMETRIC_FAILED',
        'Biometric credential creation was cancelled or failed.',
        { cause: error },
      )
    }

    if (!credential || !(credential instanceof PublicKeyCredential)) {
      throw new VaultError('BIOMETRIC_FAILED', 'Browser did not return a PublicKeyCredential.')
    }

    const credentialId = new Uint8Array(credential.rawId.slice(0))
    const ext = credential.getClientExtensionResults() as { readonly prf?: PrfExtensionOutput }

    if (!ext.prf?.enabled) {
      throw new VaultError(
        'BIOMETRIC_UNAVAILABLE',
        'This authenticator does not support the WebAuthn PRF extension.',
      )
    }

    // Some authenticators return PRF output directly on create(); others require a get() call
    const directOutput = extractPrfBytes(ext.prf.results?.first)
    if (directOutput && directOutput.length >= 32) {
      return { credentialId, prfOutput: directOutput }
    }

    const evaluatedOutput = await this.evaluatePrf({
      rpId: request.rpId,
      credentialId,
      prfSalt: request.prfSalt,
    })
    return { credentialId, prfOutput: evaluatedOutput }
  }

  async evaluatePrf(request: BiometricAssertRequest): Promise<Uint8Array> {
    if (typeof navigator === 'undefined' || !navigator.credentials) {
      throw new VaultError('BIOMETRIC_UNAVAILABLE', 'WebAuthn credentials API is unavailable.')
    }

    const getOptions = {
      publicKey: {
        challenge: randomChallenge(),
        rpId: request.rpId,
        allowCredentials: [
          {
            type: 'public-key' as const,
            id: toArrayBuffer(request.credentialId),
          },
        ],
        userVerification: 'required' as const,
        timeout: 60_000,
        extensions: {
          prf: {
            eval: {
              first: toArrayBuffer(request.prfSalt),
            },
          },
        } as AuthenticationExtensionsClientInputs,
      },
    }

    let assertion: Credential | null
    try {
      assertion = await navigator.credentials.get(getOptions)
    } catch (error) {
      throw new VaultError(
        'BIOMETRIC_FAILED',
        'Biometric unlock was cancelled or failed. Use your passphrase instead.',
        { cause: error },
      )
    }

    if (!assertion || !(assertion instanceof PublicKeyCredential)) {
      throw new VaultError('BIOMETRIC_FAILED', 'Browser did not return a WebAuthn assertion.')
    }

    const ext = assertion.getClientExtensionResults() as { readonly prf?: PrfExtensionOutput }
    const prfBytes = extractPrfBytes(ext.prf?.results?.first)
    if (!prfBytes || prfBytes.length < 32) {
      throw new VaultError(
        'BIOMETRIC_UNAVAILABLE',
        'Authenticator did not return PRF secret bytes. Use your passphrase instead.',
      )
    }
    return prfBytes
  }
}
