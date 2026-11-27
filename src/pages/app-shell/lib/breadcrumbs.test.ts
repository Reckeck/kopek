import { describe, expect, it } from 'vitest'

import { breadcrumbs } from './breadcrumbs'

const at = (name: string, params: Record<string, string> = {}, query: Record<string, string> = {}) => ({
  name,
  params,
  query,
})

describe('breadcrumbs', () => {
  it('has none on a section top and outside the sections', () => {
    expect(breadcrumbs(at('money'), null)).toEqual([])
    expect(breadcrumbs(at('transactions-calendar'), null)).toEqual([])
    expect(breadcrumbs(at('settings'), null)).toEqual([])
  })

  it('leads the rates back to «Настройки»; its other screens are sections of the page (Q33)', () => {
    expect(breadcrumbs(at('settings-rates'), null)).toEqual([{ key: 'settingsShell.title', to: { name: 'settings' } }])
    expect(breadcrumbs(at('settings', {}, { section: 'security' }), null)).toEqual([])
  })

  it('leads a tool back to «Инструменты» and the rates to «Настройки»', () => {
    expect(breadcrumbs(at('tools'), null)).toEqual([])
    expect(breadcrumbs(at('money-calculator', {}, { scenario: 'x' }), null)).toEqual([
      { key: 'tools.title', to: { name: 'tools' } },
    ])
    expect(breadcrumbs(at('tools-converter'), null)).toEqual([{ key: 'tools.title', to: { name: 'tools' } }])
    expect(breadcrumbs(at('settings-rates'), null)).toEqual([{ key: 'settingsShell.title', to: { name: 'settings' } }])
  })

  it('leads a nested page back to its section root, keeping the Budget month', () => {
    expect(breadcrumbs(at('money-category', { key: 'cafe' }, { month: '2026-10', view: 'x' }), null)).toEqual([
      { key: 'nav.section.budget', to: { name: 'money', query: { month: '2026-10' } } },
    ])
    expect(breadcrumbs(at('money-categories', {}, { category: 'taxi' }), null)).toEqual([
      { key: 'nav.section.budget', to: { name: 'money', query: {} } },
    ])
    expect(breadcrumbs(at('transactions-bonuses'), null)).toEqual([
      { key: 'nav.section.operations', to: { name: 'transactions', query: {} } },
    ])
    expect(breadcrumbs(at('crypto-module', {}, { from: '/crypto' }), null)).toEqual([
      { key: 'nav.section.capital', to: { name: 'money-wealth', query: {} } },
    ])
  })

  it('leads «Куда ушли» to Budget alone (the page is titled by its own name)', () => {
    expect(breadcrumbs(at('money-where'), null)).toEqual([
      { key: 'nav.section.budget', to: { name: 'money', query: {} } },
    ])
  })

  it('goes through the page a nested page sits under', () => {
    expect(breadcrumbs(at('capital-position', { id: 'p1' }), null).map((crumb) => crumb.key)).toEqual([
      'nav.section.capital',
      'cryptoTrack.positions.title',
    ])
    expect(breadcrumbs(at('wallet-history', { id: 's1' }), 'Тинькофф')).toEqual([
      { key: 'nav.section.capital', to: { name: 'money-wealth', query: {} } },
      { text: 'Тинькофф', to: { name: 'wallet', params: { id: 's1' } } },
    ])
  })

  it("puts a company's requisites history right under «Люди» (the contacts are its view, Q33)", () => {
    expect(breadcrumbs(at('people-contact-requisites', { id: 'c1' }), null).map((crumb) => crumb.key)).toEqual([
      'nav.section.people',
    ])
  })

  it('puts the regular payments (every view of them, Q33) and a goal right under the Budget page', () => {
    for (const name of ['money-regular', 'money-goal'])
      expect(breadcrumbs(at(name), null).map((crumb) => crumb.key)).toEqual(['nav.section.budget'])
    expect(breadcrumbs(at('money-regular', {}, { view: 'calendar' }), null).map((crumb) => crumb.key)).toEqual([
      'nav.section.budget',
    ])
  })

  it('puts a coin under «Крипто» and a DeFi position under «DeFi-позиции»', () => {
    expect(breadcrumbs(at('capital-asset', { id: 'coin:bitcoin' }), null)).toEqual([
      { key: 'nav.section.capital', to: { name: 'money-wealth', query: {} } },
      { key: 'accountsScreen.group.crypto', to: { name: 'capital-crypto', query: {} } },
    ])
    expect(breadcrumbs(at('capital-position', { id: 'p1' }), null).map((crumb) => crumb.key)).toEqual([
      'nav.section.capital',
      'cryptoTrack.positions.title',
    ])
  })

  it('leaves out a wallet step it cannot name yet', () => {
    expect(breadcrumbs(at('wallet-statement', { id: 's1' }), null)).toHaveLength(1)
  })
})
