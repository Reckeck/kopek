/** The autolock choice that turns it off. */
export const AUTOLOCK_NEVER = 'never'

/** «Сразу при сворачивании» (board 1037783): 0 minutes, the vault locks once the window is minimised or hidden. */
export const AUTOLOCK_ON_HIDE = '0'

/** The minutes the backend accepts (1 or 5-60) as the sheet offers them (boards 395222, 1037783). */
export const AUTOLOCK_MINUTES = [1, 5, 15, 30, 60] as const

/** The sheet's value for the saved settings: the minutes («0» on hide), or «never». */
export function autolockChoice(settings: AutolockSettings): string {
  return settings.enabled ? String(settings.minutes) : AUTOLOCK_NEVER
}
