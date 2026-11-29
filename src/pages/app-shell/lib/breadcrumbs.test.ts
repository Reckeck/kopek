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
    expect(breadcrumbs(at('transactions', {}, { view: 'calendar' }))).toEqual([])
    expect(breadcrumbs(at('transactions', {}, { view: 'bonuses' }))).toEqual([])
    expect(breadcrumbs(at('settings'))).toEqual([])
  })

  it('leads the rates back to «Настройки»; its other screens are sections of the page (Q33)', () => {
    expect(breadcrumbs(at('settings-rates'))).toEqual([{ key: 'settingsShell.title', to: { name: 'settings' } }])
    expect(breadcrumbs(at('settings', {}, { section: 'security' }))).toEqual([])
  })

  it('leads a tool back to «Инструменты» and the rates to «Настройки»', () => {
    expect(breadcrumbs(at('tools'))).toEqual([])
    expect(breadcrumbs(at('money-calculator', {}, { scenario: 'x' }))).toEqual([
      { key: 'tools.title', to: { name: 'tools' } },
    ])
    expect(breadcrumbs(at('tools-converter'))).toEqual([{ key: 'tools.title', to: { name: 'tools' } }])
    expect(breadcrumbs(at('settings-rates'))).toEqual([{ key: 'settingsShell.title', to: { name: 'settings' } }])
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

  it('leads «Куда ушли» to Budget alone (the page is titled by its own name)', () => {
    expect(breadcrumbs(at('money-where'))).toEqual([{ key: 'nav.section.budget', to: { name: 'money', query: {} } }])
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

  it('puts the regular payments (every view of them, Q33) and a goal right under the Budget page', () => {
    for (const name of ['money-regular', 'money-goal'])
      expect(breadcrumbs(at(name)).map((crumb) => crumb.key)).toEqual(['nav.section.budget'])
    expect(breadcrumbs(at('money-regular', {}, { view: 'calendar' })).map((crumb) => crumb.key)).toEqual([
      'nav.section.budget',
    ])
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
