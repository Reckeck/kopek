/** The autolock choice that turns it off. */
export const AUTOLOCK_NEVER = 'never'

/** The minutes the backend accepts (5-60) as the sheet offers them (board 395222). */
export const AUTOLOCK_MINUTES = [5, 15, 30, 60] as const

/** The sheet's value for the saved settings: the minutes, or «never». */
export function autolockChoice(settings: AutolockSettings): string {
  return settings.enabled ? String(settings.minutes) : AUTOLOCK_NEVER
}
