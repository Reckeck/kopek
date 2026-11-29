/** Commands: the security state. The mock keeps its level in memory; the raise moves it to `crypto`. */

import { resolve, type MockCommands } from './core'
import { mockBiometric } from './commands-security-biometric'
import { mockAppSettings, mockPassword } from './vault-data'

const params = new URLSearchParams(globalThis.location?.search ?? '')

/**
 * The level the mock vault was raised to; `null` follows the password (a PIN or none). `?level=crypto` previews level
 * 3 (the crypto module shows only there); `?biometric=…` previews the biometric screens, which exist at level 3 only.
 */
export const mockSecurityLevel: { value: SecurityLevel | null } = {
  value: params.get('level') === 'crypto' || params.has('biometric') ? 'crypto' : null,
}

const DEFAULT_AUTOLOCK: AutolockSettings = { enabled: true, minutes: 15 }

export const securityStateCommands: MockCommands = {
  security_state: () => {
    const level: SecurityLevel = mockSecurityLevel.value ?? (mockPassword.value === null ? 'ledger' : 'pin')
    const state: SecurityState = {
      level,
      min_allowed_level: level,
      has_device_keys: false,
      autolock: mockAppSettings.autolock ?? DEFAULT_AUTOLOCK,
      biometric: mockBiometric.state(),
      pin_retry_after_secs: null,
    }
    return resolve(state)
  },
}
