import type { Argon2idParams, CryptoEngine } from '../ports/crypto.ts'
import { VaultError } from './types.ts'

const MIB = 1024 * 1024

/**
 * OWASP minimum Argon2id floor for production vaults: 19 MiB memory, 2 iterations.
 */
export const MIN_PRODUCTION_ARGON2ID_MEM_BYTES = 19 * MIB
export const MIN_PRODUCTION_ARGON2ID_OPS = 2

/**
 * Anti-DoS upper bounds enforced on untrusted backup headers before allocating WASM memory.
 */
export const MAX_ALLOWED_ARGON2ID_MEM_BYTES = 256 * MIB
export const MAX_ALLOWED_ARGON2ID_OPS = 10

export const ARGON2ID_CALIBRATION_TIERS: readonly Argon2idParams[] = [
  { algorithm: 'argon2id13', memLimitBytes: 64 * MIB, opsLimit: 3 },
  { algorithm: 'argon2id13', memLimitBytes: 32 * MIB, opsLimit: 3 },
  { algorithm: 'argon2id13', memLimitBytes: 19 * MIB, opsLimit: 2 },
] as const

export interface KdfCalibrationResult {
  readonly params: Argon2idParams
  readonly measuredMs: number
  readonly tierIndex: number
  readonly fellBackDueToMemory: boolean
}

export interface KdfPolicyOptions {
  readonly allowTestFloor?: boolean
}

/**
 * Validates Argon2id parameters against security floor and anti-DoS ceiling.
 */
export function assertSafeKdfParams(
  params: Argon2idParams,
  options?: KdfPolicyOptions,
): void {
  if (params.algorithm !== 'argon2id13') {
    throw new VaultError(
      'INVALID_KDF_PARAMS',
      `Unsupported KDF algorithm: ${String(params.algorithm)}`,
    )
  }
  if (!Number.isInteger(params.opsLimit) || !Number.isInteger(params.memLimitBytes)) {
    throw new VaultError('INVALID_KDF_PARAMS', 'KDF parameters must be integers.')
  }
  const minMem = options?.allowTestFloor ? 8192 : MIN_PRODUCTION_ARGON2ID_MEM_BYTES
  const minOps = options?.allowTestFloor ? 1 : MIN_PRODUCTION_ARGON2ID_OPS

  if (params.memLimitBytes < minMem || params.opsLimit < minOps) {
    throw new VaultError(
      'INVALID_KDF_PARAMS',
      'KDF parameters are below the minimum security threshold.',
    )
  }
  if (
    params.memLimitBytes > MAX_ALLOWED_ARGON2ID_MEM_BYTES ||
    params.opsLimit > MAX_ALLOWED_ARGON2ID_OPS
  ) {
    throw new VaultError(
      'INVALID_KDF_PARAMS',
      'KDF parameters exceed safe memory or CPU bounds.',
    )
  }
}

/**
 * Calibrates Argon2id parameters empirically on the current device/runtime.
 * Selects the strongest candidate tier that executes without WASM OOM and within `maxTargetMs`.
 * Never selects parameters weaker than the OWASP minimum floor.
 */
export function calibrateArgon2id(
  crypto: CryptoEngine,
  options?: {
    readonly maxTargetMs?: number
    readonly nowMs?: () => number
    readonly tiers?: readonly Argon2idParams[]
  },
): KdfCalibrationResult {
  const maxTargetMs = options?.maxTargetMs ?? 750
  const nowMs = options?.nowMs ?? (() => performance.now())
  const tiers = options?.tiers ?? ARGON2ID_CALIBRATION_TIERS

  if (tiers.length === 0) {
    throw new VaultError('INVALID_KDF_PARAMS', 'At least one KDF tier is required.')
  }

  const salt = crypto.randomBytes(16)
  let fellBackDueToMemory = false
  let lastSuccessful: KdfCalibrationResult | null = null

  try {
    for (let i = 0; i < tiers.length; i++) {
      const tier = tiers[i]
      if (!tier) continue
      assertSafeKdfParams(tier)

      const start = nowMs()
      try {
        const derived = crypto.deriveArgon2id('mrbuck-calibration-probe', salt, 32, tier)
        crypto.memzero(derived)
        const elapsed = Math.max(0, nowMs() - start)
        const result: KdfCalibrationResult = {
          params: tier,
          measuredMs: elapsed,
          tierIndex: i,
          fellBackDueToMemory,
        }
        lastSuccessful = result
        if (elapsed <= maxTargetMs) {
          return result
        }
      } catch {
        fellBackDueToMemory = true
      }
    }

    if (lastSuccessful !== null) {
      return lastSuccessful
    }

    throw new VaultError(
      'INVALID_KDF_PARAMS',
      'Unable to allocate memory for Argon2id on this device.',
    )
  } finally {
    crypto.memzero(salt)
  }
}
