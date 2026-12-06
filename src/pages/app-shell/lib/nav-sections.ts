import type { Component } from 'vue'
import { ChartPie, House, TrendingUp, Users } from 'lucide-vue-next'

export interface NavSection {
  id: 'home' | 'budget' | 'people' | 'capital'
  icon: Component
  /** i18n key of the label. */
  key: string
  /** Route the section opens. */
  root: string
  /** Every route name that belongs to the section (the active state matches these). */
  routes: readonly string[]
  /** Routes drawn at the root's level, one switch away from it (the pages of «Бюджет»): no Back, the «+» stays. */
  tops?: readonly string[]
  /** The pages of the section, the root first: sub-items of its sidebar row, the one tab row on a phone. */
  pages?: readonly NavPage[]
}

/** A page of a section: its route and the i18n key of its name. */
export interface NavPage {
  name: string
  key: string
}

/** The pages of «Бюджет», in order (budget rework W2; «Накопления» joins in W5). */
export const BUDGET_PAGES: readonly NavPage[] = [
  { name: 'money', key: 'budgetTabs.month' },
  { name: 'money-operations', key: 'budgetTabs.operations' },
  { name: 'money-regular', key: 'budgetTabs.payments' },
  { name: 'money-reports', key: 'budgetTabs.reports' },
]

/** The four sections (spec D4; budget rework D1: «Операции» is a tab of «Бюджет») and the route names under each. */
export const NAV_SECTIONS: readonly NavSection[] = [
  { id: 'home', icon: House, key: 'nav.section.home', root: 'dashboard', routes: ['dashboard'] },
  {
    id: 'budget',
    icon: ChartPie,
    key: 'nav.section.budget',
    root: 'money',
    // The pages of the section (budget rework W2): one switch away from the month, so no Back and the «+» stays. The
    // calendar, the bonuses and the crypto operations are `?view=` of «Операции» (Q49).
    pages: BUDGET_PAGES,
    tops: BUDGET_PAGES.map((page) => page.name).filter((name) => name !== 'money'),
    routes: [
      'money',
      'money-operations',
      'money-pace',
      'money-category',
      'money-goal',
      'money-where',
      'money-reports',
      'money-regular',
      'money-categories',
      'money-taxes',
      'money-tax-calendar',
      'money-tax-reserve',
      'money-tax-export',
      'money-tax-personal',
      'money-tax-foreign',
      // «Автоматизации» is a button of the Budget page: its screens sit under Budget, which stays the active section.
      'automations',
      'automations-journal',
      'automations-alerts',
      'automation-rule',
      'automation-source',
      'workflow-new',
      'workflow-edit',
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

/** The routes at a section's top level: each root and the screens its switch opens (boards 439319, 439483). */
export const SECTION_TOP_ROUTES: readonly string[] = NAV_SECTIONS.flatMap((section) => [
  section.root,
  ...(section.tops ?? []),
])

/** Routes outside the sections: the profile menu's (settings, planned, the vault screen) and the explain screen of a hidden area. */
export const PROFILE_MENU_ROUTES: readonly string[] = ['planned', 'settings', 'unlock', 'area-off']

/** The section a route name belongs to; `undefined` for the profile menu and unknown names. */
export function sectionOfRoute(name: string): NavSection | undefined {
  return NAV_SECTIONS.find((section) => section.routes.includes(name))
}

/** The section a route is a page of (its root included); `undefined` for a nested screen and for a section without pages. */
export function sectionOfPage(name: unknown): NavSection | undefined {
  return NAV_SECTIONS.find((section) => section.pages?.some((page) => page.name === name))
}
