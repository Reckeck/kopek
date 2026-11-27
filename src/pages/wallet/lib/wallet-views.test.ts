import { describe, expect, it } from 'vitest'

import { walletLocation, walletSettingsOpen, walletViewOf } from './wallet-views'

describe('wallet views', () => {
  it('reads the view, the account for anything else and under the settings sheet', () => {
    expect(walletViewOf('history')).toBe('history')
    expect(walletViewOf('statement')).toBe('statement')
    expect(walletViewOf('settings')).toBe('account')
    expect(walletViewOf(undefined)).toBe('account')
    expect(walletSettingsOpen('settings')).toBe(true)
    expect(walletSettingsOpen('history')).toBe(false)
  })

  it('leads to a view or the sheet of one account', () => {
    expect(walletLocation('s1')).toEqual({ name: 'wallet', params: { id: 's1' }, query: {} })
    expect(walletLocation('s1', 'statement')).toEqual({
      name: 'wallet',
      params: { id: 's1' },
      query: { view: 'statement' },
    })
    expect(walletLocation('s1', 'settings')).toEqual({
      name: 'wallet',
      params: { id: 's1' },
      query: { view: 'settings' },
    })
  })
})
