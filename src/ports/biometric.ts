export interface BiometricCapability {
  readonly available: boolean
  readonly prfSupported: boolean
  readonly reason: string
}

export interface BiometricEnrollRequest {
  readonly rpId: string
  readonly rpName: string
  readonly userId: Uint8Array
  readonly userDisplayName: string
  readonly prfSalt: Uint8Array
}

export interface BiometricEnrollResult {
  readonly credentialId: Uint8Array
  readonly prfOutput: Uint8Array
}

export interface BiometricAssertRequest {
  readonly rpId: string
  readonly credentialId: Uint8Array
  readonly prfSalt: Uint8Array
}

export interface BiometricPrfPort {
  detectCapability(): Promise<BiometricCapability>
  enrollPrf(request: BiometricEnrollRequest): Promise<BiometricEnrollResult>
  evaluatePrf(request: BiometricAssertRequest): Promise<Uint8Array>
}
