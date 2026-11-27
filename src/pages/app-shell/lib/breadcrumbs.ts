import type { LocationQuery, RouteLocationRaw, RouteParams } from 'vue-router'

import { SECTION_TOP_ROUTES, sectionOfRoute } from './nav-sections'

/** One step back in the top bar's trail: an i18n key or a ready name (a wallet's), and where it leads. */
export interface Crumb {
  key?: string
  text?: string
  to: RouteLocationRaw
}

/** A page one level below another page of its section: the trail goes through it. */
interface Parent {
  name: string
  key?: string
  /** The parent is the wallet of the page (`params.id`): named by the wallet. */
  wallet?: true
}

const WALLET_PARENT: Parent = { name: 'wallet', wallet: true }
const SETTINGS_PARENT: Parent = { name: 'settings', key: 'settingsShell.title' }
const TOOLS_PARENT: Parent = { name: 'tools', key: 'tools.title' }
const PARENTS: Readonly<Record<string, Parent>> = {
  'money-goal': { name: 'money-plan', key: 'budgetScreen.screen.plan' },
  'money-regular': { name: 'money-plan', key: 'budgetScreen.screen.plan' },
  'money-utilities': { name: 'money-regular', key: 'regularScreen.title' },
  'money-payments-calendar': { name: 'money-regular', key: 'regularScreen.title' },
  'money-together-event': { name: 'money-together', key: 'eventScreen.list.title' },
  'people-contact-requisites': { name: 'contacts-list', key: 'peopleScreen.contactsTitle' },
  'crypto-positions': { name: 'capital-crypto', key: 'accountsScreen.group.crypto' },
  'capital-asset': { name: 'capital-crypto', key: 'accountsScreen.group.crypto' },
  'capital-position': { name: 'crypto-positions', key: 'cryptoTrack.positions.title' },
  'wallet-history': WALLET_PARENT,
  'wallet-statement': WALLET_PARENT,
  'wallet-settings': WALLET_PARENT,
  // «Настройки» is outside the sections: its screens lead back to it alone (mockup page 12).
  'settings-security': SETTINGS_PARENT,
  'settings-backups': SETTINGS_PARENT,
  'settings-sync': SETTINGS_PARENT,
  'settings-notifications': SETTINGS_PARENT,
  'settings-sources': SETTINGS_PARENT,
  'settings-rates': SETTINGS_PARENT,
  // «Инструменты» is outside the sections too: «Инструменты › Конвертер» (owner, 27.11).
  'money-calculator': TOOLS_PARENT,
  'tools-converter': TOOLS_PARENT,
  'settings-sync-history': { name: 'settings-sync', key: 'settingsScreen.section.sync' },
}

/** Budget keeps its month on the way back (`?month=`); the other sections start clean. */
function keptQuery(sectionId: string, query: LocationQuery): LocationQuery {
  return sectionId === 'budget' && typeof query.month === 'string' ? { month: query.month } : {}
}

/**
 * The trail before a nested page's title on a desktop (owner, 27.11): its section's root, then the page it sits under
 * when there is one — «Бюджет › План › Отпуск», «Капитал › Тинькофф › История». A section's top level and a page
 * outside the sections (settings, automations) have none. `walletName` names a wallet parent; without it that step
 * is left out rather than shown nameless.
 */
export function breadcrumbs(
  route: { name?: unknown; params: RouteParams; query: LocationQuery },
  walletName: string | null,
): Crumb[] {
  const name = typeof route.name === 'string' ? route.name : null
  if (!name || SECTION_TOP_ROUTES.includes(name)) return []
  const section = sectionOfRoute(name)
  if (!section) {
    const parent = PARENTS[name]
    return parent?.key ? [{ key: parent.key, to: { name: parent.name } }] : []
  }
  const query = keptQuery(section.id, route.query)
  const trail: Crumb[] = [{ key: section.key, to: { name: section.root, query } }]
  const parent = PARENTS[name]
  if (parent?.wallet) {
    if (walletName) trail.push({ text: walletName, to: { name: parent.name, params: { id: String(route.params.id) } } })
  } else if (parent) {
    trail.push({ key: parent.key, to: { name: parent.name, query } })
  }
  return trail
}
