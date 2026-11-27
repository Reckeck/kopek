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
    expect(breadcrumbs(at('money-plan'), null)).toEqual([])
    expect(breadcrumbs(at('transactions-calendar'), null)).toEqual([])
    expect(breadcrumbs(at('settings'), null)).toEqual([])
  })

  it('leads a settings screen back to «Настройки», the sync history to sync', () => {
    expect(breadcrumbs(at('settings-security'), null)).toEqual([
      { key: 'settingsShell.title', to: { name: 'settings' } },
    ])
    expect(breadcrumbs(at('settings-sync-history'), null)).toEqual([
      { key: 'settingsScreen.section.sync', to: { name: 'settings-sync' } },
    ])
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
    expect(breadcrumbs(at('money-categories', {}, { tab: 'rules' }), null)).toEqual([
      { key: 'nav.section.budget', to: { name: 'money', query: {} } },
    ])
    expect(breadcrumbs(at('transactions-day', { date: '2026-11-07' }), null)).toEqual([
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
    expect(breadcrumbs(at('money-goal', { id: 'g1' }), null).map((crumb) => crumb.key)).toEqual([
      'nav.section.budget',
      'budgetScreen.screen.plan',
    ])
    expect(breadcrumbs(at('wallet-history', { id: 's1' }), 'Тинькофф')).toEqual([
      { key: 'nav.section.capital', to: { name: 'money-wealth', query: {} } },
      { text: 'Тинькофф', to: { name: 'wallet', params: { id: 's1' } } },
    ])
  })

  it("puts a company's requisites history under the contacts list", () => {
    expect(breadcrumbs(at('people-contact-requisites', { id: 'c1' }), null).map((crumb) => crumb.key)).toEqual([
      'nav.section.people',
      'peopleScreen.contactsTitle',
    ])
  })

  it('puts the regular payments under the plan and their utilities and calendar under them', () => {
    expect(breadcrumbs(at('money-regular'), null).map((crumb) => crumb.key)).toEqual([
      'nav.section.budget',
      'budgetScreen.screen.plan',
    ])
    for (const name of ['money-utilities', 'money-payments-calendar'])
      expect(breadcrumbs(at(name), null).map((crumb) => crumb.key)).toEqual([
        'nav.section.budget',
        'regularScreen.title',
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
