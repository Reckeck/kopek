import { describe, expect, it } from 'vitest'

import { router } from './index'
import { routePlaceholder } from './route-placeholder'

/** Screens already rebuilt; each W4 task adds its route here. */
const REBUILT = new Set([
  'dashboard',
  'notifications',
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
  'area-off',
  'money',
  'money-category',
  'money-goal',
  'money-review',
  'money-taxes',
  'money-tax-calendar',
  'money-tax-reserve',
  'money-tax-export',
  'money-tax-personal',
  'money-tax-foreign',
  'money-upcoming',
  'money-together',
  'money-together-event',
  'money-operations',
  'automations',
  'automations-journal',
  'automation-source',
  'automation-rule',
  'workflow-new',
  'settings',
  'money-categories',
  'workflow-edit',
  // A developer tool (dev builds only), built as a real page from the start.
  'vault-browser',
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
