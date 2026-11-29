/** Commands: autolock. The mock keeps the settings in the app settings, as the backend does. */

import { resolve, type MockCommands } from './core'
import { mockAppSettings } from './vault-data'

const MIN_MINUTES = 5
const MAX_MINUTES = 60
const ON_HIDE = 0
const ONE_MINUTE = 1

const invalid = (message: string) => Promise.reject({ code: 'INVALID_INPUT', message })

export const securityAutolockCommands: MockCommands = {
  set_autolock: ({ body }) => {
    const input = body as AutolockSettings
    // As `validate_autolock`: 0 (on hide), 1, or 5-60.
    const allowed =
      input.minutes === ON_HIDE ||
      input.minutes === ONE_MINUTE ||
      (input.minutes >= MIN_MINUTES && input.minutes <= MAX_MINUTES)
    if (!Number.isInteger(input.minutes) || !allowed)
      return invalid(`autolock minutes must be ${ON_HIDE} (on hide), ${ONE_MINUTE} or ${MIN_MINUTES}-${MAX_MINUTES}`)
    // The mock device holds no exchange keys, so the lock may be off.
    mockAppSettings.autolock = { enabled: input.enabled, minutes: input.minutes }
    return resolve(mockAppSettings.autolock)
  },
  autolock_activity: () => resolve(null),
  autolock_hold_for_picker: () => resolve(null),
}
