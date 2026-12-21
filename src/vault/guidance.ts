import type { BiometricCapability } from '../ports/biometric.ts'
import type { CryptoEngine } from '../ports/crypto.ts'
import { isValidRecoveryKeyFormat } from './recovery-key.ts'

export type RecoveryGuidanceStatus =
  | 'CAN_UNLOCK_LOCAL_VAULT'
  | 'CAN_RESTORE_FROM_BACKUP'
  | 'KEY_WITHOUT_SURVIVING_COPY'
  | 'INVALID_RECOVERY_KEY'
  | 'NO_CREDENTIALS_OR_COPY'

export interface RecoveryGuidance {
  readonly status: RecoveryGuidanceStatus
  readonly recoverable: boolean
  readonly headline: string
  readonly explanation: string
  readonly nextSteps: readonly string[]
}

export interface RecoveryDiagnosisInput {
  readonly hasLocalVault: boolean
  readonly hasBackupFile: boolean
  readonly recoveryKeyInput?: string
}

/**
 * Evaluates what recovery path is available and explicitly explains local-only limits
 * when a user supplies a recovery key without any surviving encrypted vault or backup file.
 */
export function diagnoseRecoveryState(
  crypto: CryptoEngine,
  input: RecoveryDiagnosisInput,
): RecoveryGuidance {
  const trimmedKey = input.recoveryKeyInput?.trim() ?? ''
  const keyProvided = trimmedKey.length > 0

  if (keyProvided && !isValidRecoveryKeyFormat(crypto, trimmedKey)) {
    return {
      status: 'INVALID_RECOVERY_KEY',
      recoverable: false,
      headline: 'Recovery key format could not be verified',
      explanation:
        'The recovery key failed its checksum check. Verify each 5-character group before trying again.',
      nextSteps: [
        'Re-check every group of your saved recovery key for typos.',
        'If you still remember your passphrase, unlock with your passphrase instead.',
      ],
    }
  }

  if (input.hasBackupFile) {
    return {
      status: 'CAN_RESTORE_FROM_BACKUP',
      recoverable: true,
      headline: 'Encrypted backup file ready for staged restore',
      explanation:
        'MrBuck will decrypt and verify the backup file in staging and show what will change before replacing any local vault.',
      nextSteps: [
        'Enter the backup passphrase or your recovery key to verify the encrypted backup.',
        'Review the staged record counts before confirming restore.',
      ],
    }
  }

  if (input.hasLocalVault) {
    return {
      status: 'CAN_UNLOCK_LOCAL_VAULT',
      recoverable: true,
      headline: 'Local encrypted vault found on this device',
      explanation:
        'Use your passphrase, enrolled biometric unlock, or recovery key to unlock the encrypted vault stored on this device.',
      nextSteps: [
        'Unlock locally with your passphrase or recovery key.',
        'Export an encrypted backup regularly because browser storage can be cleared or evicted.',
      ],
    }
  }

  if (keyProvided) {
    return {
      status: 'KEY_WITHOUT_SURVIVING_COPY',
      recoverable: false,
      headline: 'A recovery key alone cannot restore missing records',
      explanation:
        'Your recovery key has a valid format, but there is no encrypted vault on this device and no encrypted backup file selected. Because MrBuck never stores your financial data on any server, a recovery key can only unlock a surviving encrypted vault or encrypted backup file.',
      nextSteps: [
        'Locate an exported MrBuck encrypted backup file (.mrbuck-backup) from your own storage.',
        'If another paired device still holds your vault, export an encrypted backup from that device.',
        'If no encrypted backup or other device copy survives, prior records cannot be reconstructed and you will need to set up a new local vault.',
      ],
    }
  }

  return {
    status: 'NO_CREDENTIALS_OR_COPY',
    recoverable: false,
    headline: 'No local vault or encrypted backup selected',
    explanation:
      'MrBuck keeps all financial data locally on your device. Create a new encrypted vault or select an existing encrypted backup file to restore.',
    nextSteps: [
      'Start local security setup to create a new encrypted vault.',
      'Or select an exported encrypted backup file to restore on this device.',
    ],
  }
}

export function formatBiometricFallbackGuidance(capability: BiometricCapability): string {
  if (capability.available && capability.prfSupported) {
    return 'Biometric unlock (WebAuthn PRF) is available on this device. Your passphrase remains enabled as a fallback at all times.'
  }
  return `Biometric unlock is unavailable on this browser or authenticator (${capability.reason}). Use your passphrase to unlock; your vault stays fully encrypted locally.`
}
