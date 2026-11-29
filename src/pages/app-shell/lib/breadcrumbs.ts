import type { LocationQuery, RouteLocationRaw, RouteParams } from 'vue-router'

import { SECTION_TOP_ROUTES, sectionOfRoute } from './nav-sections'

/** One step back in the top bar's trail: an i18n key, and where it leads. */
export interface Crumb {
  key: string
  to: RouteLocationRaw
}

/** A page one level below another page of its section: the trail goes through it. */
interface Parent {
  name: string
  key: string
}

const SETTINGS_PARENT: Parent = { name: 'settings', key: 'settingsShell.title' }
const TOOLS_PARENT: Parent = { name: 'tools', key: 'tools.title' }
const PARENTS: Readonly<Record<string, Parent>> = {
  'money-together-event': { name: 'money-together', key: 'eventScreen.list.title' },
  'crypto-positions': { name: 'capital-crypto', key: 'accountsScreen.group.crypto' },
  'capital-asset': { name: 'capital-crypto', key: 'accountsScreen.group.crypto' },
  'capital-position': { name: 'crypto-positions', key: 'cryptoTrack.positions.title' },
  // «Настройки» is outside the sections: the rates lead back to it alone (its other screens are sections, Q33).
  'settings-rates': SETTINGS_PARENT,
  // «Инструменты» is outside the sections too: «Инструменты › Конвертер» (owner, 27.11).
  'money-calculator': TOOLS_PARENT,
  'tools-converter': TOOLS_PARENT,
}

/** Budget keeps its month on the way back (`?month=`); the other sections start clean. */
function keptQuery(sectionId: string, query: LocationQuery): LocationQuery {
  return sectionId === 'budget' && typeof query.month === 'string' ? { month: query.month } : {}
}

/**
 * The trail before a nested page's title on a desktop (owner, 27.11): its section's root, then the page it sits under
 * when there is one — «Капитал › DeFi-позиции › Aave». A section's top level and a page outside the sections
 * (settings, automations) have none. An account's history and statement are views of its page (Q49): no step.
 */
export function breadcrumbs(route: { name?: unknown; params: RouteParams; query: LocationQuery }): Crumb[] {
  const name = typeof route.name === 'string' ? route.name : null
  if (!name || SECTION_TOP_ROUTES.includes(name)) return []
  const section = sectionOfRoute(name)
  if (!section) {
    const parent = PARENTS[name]
    return parent ? [{ key: parent.key, to: { name: parent.name } }] : []
  }
  const query = keptQuery(section.id, route.query)
  const trail: Crumb[] = [{ key: section.key, to: { name: section.root, query } }]
  const parent = PARENTS[name]
  if (parent) trail.push({ key: parent.key, to: { name: parent.name, query } })
  return trail
}
