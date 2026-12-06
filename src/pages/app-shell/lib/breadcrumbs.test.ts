import { describe, expect, it } from 'vitest'

import { breadcrumbs } from './breadcrumbs'

const at = (name: string, params: Record<string, string> = {}, query: Record<string, string> = {}) => ({
  name,
  params,
  query,
})

describe('breadcrumbs', () => {
  it('has none on a section top and outside the sections', () => {
    expect(breadcrumbs(at('money'))).toEqual([])
    // The Operations views (`?view=calendar|bonuses|crypto`, Q49) are its top level.
    expect(breadcrumbs(at('money-operations', {}, { view: 'calendar' }))).toEqual([])
    expect(breadcrumbs(at('money-operations', {}, { view: 'bonuses' }))).toEqual([])
    expect(breadcrumbs(at('settings'))).toEqual([])
  })

  it('leads a nested page back to its section root, keeping the Budget month', () => {
    expect(breadcrumbs(at('money-category', { key: 'cafe' }, { month: '2026-10', view: 'x' }))).toEqual([
      { key: 'nav.section.budget', to: { name: 'money', query: { month: '2026-10' } } },
    ])
    expect(breadcrumbs(at('money-categories', {}, { category: 'taxi' }))).toEqual([
      { key: 'nav.section.budget', to: { name: 'money', query: {} } },
    ])
    expect(breadcrumbs(at('crypto-module', {}, { from: '/crypto' }))).toEqual([
      { key: 'nav.section.capital', to: { name: 'money-wealth', query: {} } },
    ])
  })

  it("leads a category's month to Budget alone (the page is titled by its own name)", () => {
    expect(breadcrumbs(at('money-category'))).toEqual([{ key: 'nav.section.budget', to: { name: 'money', query: {} } }])
  })

  it('goes through the page a nested page sits under', () => {
    expect(breadcrumbs(at('capital-position', { id: 'p1' })).map((crumb) => crumb.key)).toEqual([
      'nav.section.capital',
      'cryptoTrack.positions.title',
    ])
    // An account's history and statement are views of its page (Q49): right under «Капитал».
    expect(breadcrumbs(at('wallet', { id: 's1' }, { view: 'history' }))).toEqual([
      { key: 'nav.section.capital', to: { name: 'money-wealth', query: {} } },
    ])
  })

  it("puts a company's requisites history right under «Люди» (the contacts are its view, Q33)", () => {
    expect(breadcrumbs(at('people-contact-requisites', { id: 'c1' })).map((crumb) => crumb.key)).toEqual([
      'nav.section.people',
    ])
  })

  it('puts a goal and a category right under the Budget page; its tabs are the top level (budget rework W2)', () => {
    for (const name of ['money-category', 'money-goal'])
      expect(breadcrumbs(at(name)).map((crumb) => crumb.key)).toEqual(['nav.section.budget'])
    for (const name of ['money-operations', 'money-regular', 'money-reports']) expect(breadcrumbs(at(name))).toEqual([])
    expect(breadcrumbs(at('money-regular', {}, { view: 'calendar' }))).toEqual([])
  })

  it('puts a coin under «Крипто» and a DeFi position under «DeFi-позиции»', () => {
    expect(breadcrumbs(at('capital-asset', { id: 'coin:bitcoin' }))).toEqual([
      { key: 'nav.section.capital', to: { name: 'money-wealth', query: {} } },
      { key: 'accountsScreen.group.crypto', to: { name: 'capital-crypto', query: {} } },
    ])
    expect(breadcrumbs(at('capital-position', { id: 'p1' })).map((crumb) => crumb.key)).toEqual([
      'nav.section.capital',
      'cryptoTrack.positions.title',
    ])
  })
})
