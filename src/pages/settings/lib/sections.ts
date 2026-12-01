/** The desktop list of «Настройки» (board 396344), top to bottom; on a phone the same groups are cards (board 394733). */
export const SETTINGS_SECTIONS = [
  'appearance',
  'accounting',
  'modules',
  'taxes',
  'documents',
  'vault',
  'sync',
  'device',
  'about',
] as const

export type SettingsListSection = (typeof SETTINGS_SECTIONS)[number]

/**
 * The screens a section's rows open, each a `?section=` of «Настройки» too (owner, 27.11, Q33: no settings
 * sub-pages), with the list row that stays lit while one is open.
 */
export const SETTINGS_SUBSECTIONS = {
  security: 'vault',
  backups: 'vault',
  'sync-history': 'sync',
  notifications: 'accounting',
  sources: 'accounting',
} as const satisfies Record<string, SettingsListSection>

export type SettingsSubsection = keyof typeof SETTINGS_SUBSECTIONS
export type SettingsSectionId = SettingsListSection | SettingsSubsection

/** The title of a section opened on its own (a phone, a sub-section). */
export const SECTION_TITLE: Readonly<Record<SettingsSectionId, string>> = {
  appearance: 'settingsScreen.section.appearance',
  accounting: 'settingsScreen.section.accounting',
  modules: 'settingsScreen.section.modules',
  taxes: 'settingsScreen.section.taxes',
  documents: 'settingsScreen.section.documents',
  vault: 'settingsScreen.section.vault',
  sync: 'settingsScreen.section.sync',
  device: 'settingsScreen.section.device',
  about: 'settingsScreen.section.about',
  security: 'settingsScreen.protection',
  backups: 'settingsScreen.backups',
  'sync-history': 'settingsScreen.syncHistory',
  notifications: 'settingsScreen.notifications',
  sources: 'settingsScreen.sources',
}

const isSubsection = (value: unknown): value is SettingsSubsection =>
  typeof value === 'string' && Object.hasOwn(SETTINGS_SUBSECTIONS, value)

/** The section a `?section=` names, the first one for anything else. */
export function sectionOf(value: unknown): SettingsSectionId {
  if (isSubsection(value)) return value
  return SETTINGS_SECTIONS.find((id) => id === value) ?? 'appearance'
}

/** The list row lit for a section: its own, or the one whose row opened the sub-section. */
export function listSectionOf(section: SettingsSectionId): SettingsListSection {
  return isSubsection(section) ? SETTINGS_SUBSECTIONS[section] : section
}

/** Whether a `?section=` names a section at all (a phone shows it alone then, the cards otherwise). */
export function namesSection(value: unknown): boolean {
  return isSubsection(value) || SETTINGS_SECTIONS.some((id) => id === value)
}
