import { describe, expect, it } from 'vitest'

import { tourLocation } from './tour-route'
import { tourIdOf } from './tours'

describe('view tours (Q33)', () => {
  it('names the tour of a page view by its query', () => {
    expect(tourIdOf('settings', { section: 'backups' })).toBe('settings-backups')
    expect(tourIdOf('notifications', { view: 'reminders' })).toBe('automations-reminders')
    expect(tourIdOf('notifications', { view: 'alerts' })).toBe('notifications-alerts')
    expect(tourIdOf('settings', { section: 'appearance' })).toBe('settings')
    expect(tourIdOf('workflow-edit')).toBe('workflow-new')
  })

  it('opens a view tour on its page view', () => {
    expect(tourLocation('money-utilities', null)).toEqual({
      name: 'money-upcoming',
      query: { view: 'utilities', tour: 'money-utilities' },
    })
    expect(tourLocation('money', null)).toEqual({ name: 'money', query: { tour: 'money' } })
  })

  it('opens the Operations and wallet views (Q49), a wallet one only with a wallet to show', () => {
    expect(tourIdOf('money-operations', { view: 'bonuses' })).toBe('transactions-bonuses')
    expect(tourLocation('transactions-calendar', null)).toEqual({
      name: 'money-operations',
      query: { view: 'calendar', tour: 'transactions-calendar' },
    })
    // The settings sit on the account itself (Q68): no view, no tour of their own.
    expect(tourIdOf('wallet', { view: 'settings' })).toBe('wallet')
    expect(tourLocation('wallet-statement', 's1')).toEqual({
      name: 'wallet',
      params: { id: 's1' },
      query: { view: 'statement', tour: 'wallet-statement' },
    })
    expect(tourLocation('wallet-history', null)).toBeNull()
    expect(tourLocation('wallet', 's1')).toEqual({ name: 'wallet', params: { id: 's1' }, query: { tour: 'wallet' } })
  })

  it('opens «Люди» on the contacts; the balances are `?view=balances` with the old tour', () => {
    expect(tourIdOf('contacts')).toBe('contacts-list')
    expect(tourIdOf('contacts', { view: 'balances' })).toBe('contacts')
    expect(tourLocation('contacts', null)).toEqual({
      name: 'contacts',
      query: { view: 'balances', tour: 'contacts' },
    })
  })
})
