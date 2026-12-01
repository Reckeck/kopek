import type { Component } from 'vue'
import { ChartPie, House, List, TrendingUp, Users, Zap } from 'lucide-vue-next'

export interface NavSection {
  id: 'home' | 'operations' | 'budget' | 'people' | 'capital'
  icon: Component
  /** i18n key of the label. */
  key: string
  /** Route the section opens. */
  root: string
  /** Every route name that belongs to the section (the active state matches these). */
  routes: readonly string[]
  /** Routes drawn at the root's level, one switch away from it (the operations calendar): no Back, the «+» stays. */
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
    // The calendar, the bonuses and the crypto operations are its `?view=` (Q49): the phone's bar has no Back there.
    routes: ['transactions'],
  },
  {
    id: 'budget',
    icon: ChartPie,
    key: 'nav.section.budget',
    root: 'money',
    routes: [
      'money',
      'money-pace',
      'money-category',
      'money-goal',
      'money-where',
      'money-regular',
      'money-categories',
      'money-taxes',
      'money-tax-calendar',
      'money-tax-reserve',
      'money-tax-export',
      'money-tax-personal',
      'money-tax-foreign',
    ],
  },
  {
    id: 'people',
    icon: Users,
    key: 'nav.section.people',
    root: 'contacts',
    routes: [
      'contacts',
      'people-contact',
      'people-contact-requisites',
      'money-together',
      'money-together-event',
      // Invoices, acts and contracts with counterparties (v3.6, ADR 08).
      'documents',
      'document',
      'document-templates',
      'document-template',
    ],
  },
  {
    id: 'capital',
    icon: TrendingUp,
    key: 'nav.section.capital',
    root: 'money-wealth',
    routes: [
      'money-wealth',
      'wallet',
      'capital-crypto',
      'crypto-positions',
      'capital-asset',
      'capital-position',
      // The crypto module hidden (owner, Q17): its explain screen sits in Capital, like the module's screens.
      'crypto-module',
    ],
  },
]

/**
 * «Автоматизации» in the desktop sidebar under the five sections (Q116): its routes stay the profile menu's (the
 * phone reaches it there, its bar keeps five sections), the row is active on any of them.
 */
export const AUTOMATIONS_NAV = {
  id: 'automations',
  icon: Zap,
  key: 'nav.automations',
  root: 'automations',
  routes: [
    'automations',
    'automations-journal',
    'automations-alerts',
    'automation-rule',
    'automation-source',
    'workflow-new',
    'workflow-edit',
  ],
} as const

/** The routes at a section's top level: each root and the screens its switch opens (boards 439319, 439483). */
export const SECTION_TOP_ROUTES: readonly string[] = NAV_SECTIONS.flatMap((section) => [
  section.root,
  ...(section.tops ?? []),
])

/** Routes reached from the profile menu, not from a section (settings, automations, the tools, the vault screen). */
export const PROFILE_MENU_ROUTES: readonly string[] = [
  'automations',
  'planned',
  'automations-journal',
  'automations-alerts',
  'automation-rule',
  'automation-source',
  'workflow-new',
  'workflow-edit',
  'settings',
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
