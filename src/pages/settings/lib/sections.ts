import type { AreaId } from '@/shared/lib/areas'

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
  agents: 'vault',
  backups: 'vault',
  'sync-history': 'sync',
  notifications: 'accounting',
  sources: 'accounting',
  'bank-push': 'accounting',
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
  agents: 'agents.title',
  backups: 'settingsScreen.backups',
  'sync-history': 'settingsScreen.syncHistory',
  notifications: 'settingsScreen.notifications',
  sources: 'settingsScreen.sources',
  'bank-push': 'bankPush.settingsTitle',
}

/** The sections that belong to an area (spec app-levels, «Бизнес»: «Налоги» and «Документы»); the rest are always there. */
export const SECTION_AREAS: Readonly<Partial<Record<SettingsSectionId, AreaId>>> = {
  taxes: 'business',
  documents: 'business',
}

/** Whether a section is drawn given which areas are on (all `false` until the vault settings arrive, D7). */
export function sectionShown(id: SettingsSectionId, on: Readonly<Record<AreaId, boolean>>): boolean {
  const area = SECTION_AREAS[id]
  return area === undefined || on[area]
}

const isSubsection = (value: unknown): value is SettingsSubsection =>
  typeof value === 'string' && Object.hasOwn(SETTINGS_SUBSECTIONS, value)

/** The section a `?section=` names, the first one for anything else, a hidden one included (`on`). */
export function sectionOf(value: unknown, on?: Readonly<Record<AreaId, boolean>>): SettingsSectionId {
  const named = isSubsection(value) ? value : SETTINGS_SECTIONS.find((id) => id === value)
  return named && (!on || sectionShown(named, on)) ? named : 'appearance'
}

/** The list row lit for a section: its own, or the one whose row opened the sub-section. */
export function listSectionOf(section: SettingsSectionId): SettingsListSection {
  return isSubsection(section) ? SETTINGS_SUBSECTIONS[section] : section
}

/** Whether a `?section=` names a section at all (a phone shows it alone then, the cards otherwise). */
export function namesSection(value: unknown, on?: Readonly<Record<AreaId, boolean>>): boolean {
  const named = isSubsection(value) ? value : SETTINGS_SECTIONS.find((id) => id === value)
  return named !== undefined && (!on || sectionShown(named, on))
}
