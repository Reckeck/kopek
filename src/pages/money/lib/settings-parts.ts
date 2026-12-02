/** The parts of «Настроить бюджет». */
export type SettingsPart = 'limits' | 'envelopes' | 'fund' | 'carry' | 'bills' | 'goals' | 'settings'

export interface SettingsPartContext {
  advanced: boolean
  hasBills: boolean
  hasFund: boolean
  hasEnvelopes: boolean
}

/**
 * Which parts the sheet lists (spec app-levels, D2): limits, goals and the plan's settings at every level; envelopes (while the vault has none)
 * and the carry-over are the advanced level's; the emergency fund stays at the simple level once it is set up; fixed bills
 * only when some are on.
 */
export function settingsPartShown(part: SettingsPart, context: SettingsPartContext): boolean {
  if (part === 'bills') return context.hasBills
  if (part === 'fund') return context.advanced || context.hasFund
  if (part === 'envelopes') return context.advanced || context.hasEnvelopes
  if (part === 'carry') return context.advanced
  return true
}
