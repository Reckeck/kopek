/** The parts of «План месяца» that depend on the level or on what the vault has. */
export type SettingsPart = 'envelopes' | 'fund' | 'carry' | 'bills'

export interface SettingsPartContext {
  advanced: boolean
  hasBills: boolean
  hasFund: boolean
  hasEnvelopes: boolean
}

/**
 * Which parts the plan sheet draws (spec app-levels, D2): envelopes (while the vault has none) and the carry-over are
 * the advanced level's; the emergency fund stays at the simple level once it is set up; fixed bills only when some are on.
 */
export function settingsPartShown(part: SettingsPart, context: SettingsPartContext): boolean {
  if (part === 'bills') return context.hasBills
  if (part === 'fund') return context.advanced || context.hasFund
  if (part === 'envelopes') return context.advanced || context.hasEnvelopes
  return context.advanced
}
