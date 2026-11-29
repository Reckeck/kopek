import { describe, expect, it } from 'vitest'

import { walletLocation, walletViewOf } from './wallet-views'

describe('wallet views', () => {
  it('reads the view, the account for anything else (the settings are on the account, Q68)', () => {
    expect(walletViewOf('history')).toBe('history')
    expect(walletViewOf('statement')).toBe('statement')
    expect(walletViewOf('settings')).toBe('account')
    expect(walletViewOf(undefined)).toBe('account')
  })

  it('leads to a view of one account', () => {
    expect(walletLocation('s1')).toEqual({ name: 'wallet', params: { id: 's1' }, query: {} })
    expect(walletLocation('s1', 'statement')).toEqual({
      name: 'wallet',
      params: { id: 's1' },
      query: { view: 'statement' },
    })
  })
})
