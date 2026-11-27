/** The desktop list of «Настройки» (board 396344), top to bottom; on a phone the same groups are cards (board 394733). */
export const SETTINGS_SECTIONS = [
  'appearance',
  'accounting',
  'modules',
  'taxes',
  'vault',
  'sync',
  'device',
  'about',
] as const

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]

/** The section a `?section=` names, the first one for anything else. */
export function sectionOf(value: unknown): SettingsSectionId {
  return SETTINGS_SECTIONS.find((id) => id === value) ?? 'appearance'
}
