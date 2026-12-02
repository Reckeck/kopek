/** Why a fingerprint confirmation failed, as the key of the line under the button (`biometric.confirm.*`). */
export type BiometricConfirmReason = 'password' | 'reset' | 'failed'

const REASON_BY_CODE: Record<string, BiometricConfirmReason> = {
  BIOMETRIC_PASSWORD_REQUIRED: 'password',
  BIOMETRIC_INVALIDATED: 'reset',
}

/** Everything but an expired window and a reset binding reads as «did not work»: cancelled, not recognised, failed. */
export function confirmReasonFor(code: string): BiometricConfirmReason {
  return REASON_BY_CODE[code] ?? 'failed'
}
