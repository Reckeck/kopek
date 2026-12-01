import { describe, expect, it } from 'vitest'

import { router } from './index'
import { routePlaceholder } from './route-placeholder'

/** Screens already rebuilt; each W4 task adds its route here. */
const REBUILT = new Set([
  'dashboard',
  'planned',
  'contacts',
  'people-contact',
  'people-contact-requisites',
  'documents',
  'document',
  'document-templates',
  'document-template',
  'unlock',
  'wallet',
  'money-wealth',
  'capital-crypto',
  'crypto-positions',
  'capital-asset',
  'capital-position',
  'crypto-module',
  'money',
  'money-pace',
  'money-category',
  'money-goal',
  'money-where',
  'money-taxes',
  'money-tax-calendar',
  'money-tax-reserve',
  'money-tax-export',
  'money-tax-personal',
  'money-tax-foreign',
  'money-calculator',
  'money-regular',
  'money-together',
  'money-together-event',
  'transactions',
  'automations',
  'automations-journal',
  'automations-alerts',
  'automation-source',
  'automation-rule',
  'workflow-new',
  'settings',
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
    for (const route of leaves) {
      if (REBUILT.has(String(route.name)))
        expect(route.components?.default, String(route.name)).not.toBe(routePlaceholder)
      else expect(route.components?.default, String(route.name)).toBe(routePlaceholder)
    }
  })
})
