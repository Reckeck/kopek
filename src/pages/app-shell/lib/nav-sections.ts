import type { Component } from 'vue'
import { ChartPie, House, List, TrendingUp, Users } from 'lucide-vue-next'

export interface NavSection {
  id: 'home' | 'operations' | 'budget' | 'people' | 'capital'
  icon: Component
  /** i18n key of the label. */
  key: string
  /** Route the section opens. */
  root: string
  /** Every route name that belongs to the section (the active state matches these). */
  routes: readonly string[]
  /** Routes drawn at the root's level, one switch away from it (the operations calendar; `/money/month` = the Budget page): no Back, the «+» stays. */
  tops?: readonly string[]
}

/** The five sections (spec D4) and the route names under each; names and paths are unchanged. */
export const NAV_SECTIONS: readonly NavSection[] = [
  { id: 'home', icon: House, key: 'nav.section.home', root: 'dashboard', routes: ['dashboard'] },
  {
    id: 'operations',
    icon: List,
    key: 'nav.section.operations',
    root: 'transactions',
    routes: ['transactions', 'transactions-calendar', 'transactions-day', 'transactions-bonuses', 'crypto-operations'],
    // The calendar is the switch's other screen: the phone's bar has no Back there (board 374275).
    tops: ['transactions-calendar'],
  },
  {
    id: 'budget',
    icon: ChartPie,
    key: 'nav.section.budget',
    root: 'money',
    routes: [
      'money',
      'money-month',
      'money-plan',
      'money-pace',
      'money-category',
      'money-goal',
      'money-where',
      'money-regular',
      'money-utilities',
      'money-payments-calendar',
      'money-health',
      'money-categories',
    ],
    tops: ['money-month'],
  },
  {
    id: 'people',
    icon: Users,
    key: 'nav.section.people',
    root: 'contacts',
    routes: [
      'contacts',
      'contacts-list',
      'people-debts',
      'people-contact',
      'people-contact-requisites',
      'money-together',
      'money-together-event',
    ],
  },
  {
    id: 'capital',
    icon: TrendingUp,
    key: 'nav.section.capital',
    root: 'money-wealth',
    routes: [
      'money-wealth',
      'stores',
      'wallet',
      'wallet-history',
      'wallet-statement',
      'wallet-settings',
      'money-investments',
      'capital-crypto',
      'crypto-positions',
      'capital-asset',
      'capital-position',
      // The crypto module hidden (owner, Q17): its explain screen sits in Capital, like the module's screens.
      'crypto-module',
    ],
  },
]

/** The routes at a section's top level: each root and the screens its switch opens (boards 439319, 439483). */
export const SECTION_TOP_ROUTES: readonly string[] = NAV_SECTIONS.flatMap((section) => [
  section.root,
  ...(section.tops ?? []),
])

/** Routes reached from the profile menu, not from a section (settings, automations, the tools, the vault screen). */
export const PROFILE_MENU_ROUTES: readonly string[] = [
  'automations',
  'automations-journal',
  'automations-workflows',
  'automations-reminders',
  'automations-alerts',
  'automations-sources',
  'automation-rule',
  'automation-source',
  'automations-templates',
  'workflow-new',
  'workflow-edit',
  'settings',
  'settings-security',
  'settings-backups',
  'settings-sync',
  'settings-sync-history',
  'settings-notifications',
  'settings-sources',
  'settings-rates',
  'tools',
  'tools-converter',
  'money-calculator',
  'unlock',
]

/** The section a route name belongs to; `undefined` for the profile menu and unknown names. */
export function sectionOfRoute(name: string): NavSection | undefined {
  return NAV_SECTIONS.find((section) => section.routes.includes(name))
}
