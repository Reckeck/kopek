import { describe, expect, it } from 'vitest'

import { router } from './index'
import { routePlaceholder } from './route-placeholder'

/** Screens already rebuilt; each W4 task adds its route here. */
const REBUILT = new Set([
  'dashboard',
  'contacts',
  'contacts-list',
  'people-debts',
  'people-contact',
  'people-contact-requisites',
  'unlock',
  'stores',
  'wallet',
  'wallet-settings',
  'wallet-history',
  'wallet-statement',
  'money-wealth',
  'money-investments',
  'capital-crypto',
  'crypto-positions',
  'capital-asset',
  'capital-position',
  'crypto-module',
  'money',
  'money-plan',
  'money-month',
  'money-pace',
  'money-category',
  'money-goal',
  'money-where',
  'money-calculator',
  'money-regular',
  'money-utilities',
  'money-payments-calendar',
  'money-together',
  'money-together-event',
  'transactions',
  'transactions-calendar',
  'transactions-day',
  'transactions-bonuses',
  'crypto-operations',
  'automations',
  'automations-journal',
  'automations-workflows',
  'automations-reminders',
  'automations-alerts',
  'automations-sources',
  'automation-source',
  'automation-rule',
  'automations-templates',
  'workflow-new',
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
  'money-categories',
  'workflow-edit',
])

describe('route placeholder', () => {
  it('is the body of every named leaf route except the dashboard shell parent', () => {
    const leaves = router
      .getRoutes()
      .filter(
        (route) => route.name && !REBUILT.has(String(route.name)) && !route.redirect && route.children.length === 0,
      )
    expect(leaves.length).toBeGreaterThan(0)
    for (const route of leaves) {
      if (REBUILT.has(String(route.name)))
        expect(route.components?.default, String(route.name)).not.toBe(routePlaceholder)
      else expect(route.components?.default, String(route.name)).toBe(routePlaceholder)
    }
  })
})
