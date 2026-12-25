import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { NAV_SECTIONS, PROFILE_MENU_ROUTES, SECTION_TOP_ROUTES, sectionOfPage, sectionOfRoute } from './nav-sections'

const routerDir = join(process.cwd(), 'src/app/providers/router')

function namedRoutes(): string[] {
  const names = new Set<string>()
  const routeFiles = readdirSync(routerDir).filter(
    // Developer route files (`dev.*.ts`, debug builds only) belong to no section and to no menu.
    (entry) => entry.endsWith('.ts') && !entry.endsWith('.d.ts') && !entry.startsWith('dev.'),
  )
  for (const file of routeFiles) {
    for (const match of readFileSync(join(routerDir, file), 'utf8').matchAll(/^\s*name: '([^']+)'/gm)) {
      names.add(match[1])
    }
  }
  return [...names]
}

describe('nav sections', () => {
  it('lists the four sections', () => {
    expect(NAV_SECTIONS.map((section) => section.id)).toEqual(['home', 'budget', 'people', 'capital'])
  })

  it('keeps «Операции» under Budget, its tabs at the top level (budget rework W2)', () => {
    expect(sectionOfRoute('money-operations')?.id).toBe('budget')
    for (const name of ['money-operations', 'money-review']) expect(SECTION_TOP_ROUTES).toContain(name)
    expect(SECTION_TOP_ROUTES).not.toContain('money-category')
  })

  it('lists the pages of «Бюджет» for the sidebar and the phone row, the root first (budget rework W2, revised)', () => {
    const budget = NAV_SECTIONS.find((section) => section.id === 'budget')
    expect(budget?.pages?.map((page) => page.name)).toEqual([
      'money',
      'money-operations',
      'money-upcoming',
      'money-review',
    ])
    expect(budget?.pages?.[0].name).toBe(budget?.root)
    expect(sectionOfPage('money-review')?.id).toBe('budget')
    expect(sectionOfRoute('money-upcoming')?.id).toBe('budget')
    expect(sectionOfPage('money-upcoming')?.id).toBe('budget')
    expect(sectionOfPage('money-category')).toBeUndefined()
    expect(sectionOfPage('dashboard')).toBeUndefined()
  })

  it('maps every named router route to exactly one section or the profile menu', () => {
    const names = namedRoutes()
    expect(names.length).toBeGreaterThan(20)
    for (const name of names) {
      const owners = NAV_SECTIONS.filter((section) => section.routes.includes(name)).length
      const inProfile = PROFILE_MENU_ROUTES.includes(name) ? 1 : 0
      expect({ name, owners: owners + inProfile }).toEqual({ name, owners: 1 })
    }
  })

  it('lists no route the router does not have', () => {
    const names = new Set(namedRoutes())
    const listed = [...NAV_SECTIONS.flatMap((section) => section.routes), ...PROFILE_MENU_ROUTES]
    expect(listed.filter((name) => !names.has(name))).toEqual([])
  })

  it('opens a route of its own section from the root', () => {
    for (const section of NAV_SECTIONS) expect(section.routes).toContain(section.root)
    expect(sectionOfRoute('money-together-event')?.id).toBe('people')
  })

  it('keeps the screens of «Автоматизации» under Budget, the active section', () => {
    for (const name of ['automations', 'automations-journal', 'workflow-edit']) {
      expect(sectionOfRoute(name)?.id).toBe('budget')
    }
  })
})
