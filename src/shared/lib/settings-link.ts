import type { LocationQuery, LocationQueryRaw, RouteLocationRaw } from 'vue-router'

/** Query that opens the settings window on a tab (and section): `?settings=accounting&section=rules`. */
export function settingsQuery(current: LocationQueryRaw, tab = 'app', section?: string): LocationQueryRaw {
  const next: LocationQueryRaw = { ...current, settings: tab }
  if (section) next.section = section
  else delete next.section
  return next
}

/** The same query without the settings window. */
export function withoutSettings(current: LocationQueryRaw): LocationQueryRaw {
  const { settings: _settings, section: _section, ...rest } = current
  return rest
}

/** The groups of the old window that have a section of «Настройки» now; `list` and `app` open the first one. */
const LEGACY_SECTION: Readonly<Record<string, string>> = { accounting: 'accounting', vault: 'vault', help: 'about' }

/**
 * Where a link with `?settings=<group>` lands now that the window is a page (mockup page 12): the crypto group on
 * «Источники данных», sync on its section, the rest on a section of «Настройки». Null without the key.
 */
export function settingsTarget(query: LocationQuery): RouteLocationRaw | null {
  const group = query.settings
  if (typeof group !== 'string') return null
  if (group === 'crypto') return { name: 'settings', query: { section: 'sources' } }
  if (group === 'sync') return { name: 'settings', query: { section: 'sync' } }
  const section = LEGACY_SECTION[group]
  return section ? { name: 'settings', query: { section } } : { name: 'settings' }
}
