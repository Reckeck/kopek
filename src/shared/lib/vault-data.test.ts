import { QueryClient } from '@tanstack/vue-query'
import { describe, expect, it } from 'vitest'

import { invalidateVaultData, isVaultDerived } from './vault-data'

describe('isVaultDerived', () => {
  it.each([
    [['utilities']],
    [['utility-bill', 'p1', '2026-11']],
    [['transactions', 'page', {}]],
    [['budget-status']],
    [['contacts', 'balances']],
    [['expected', 'list']],
    [['crypto', 'accounts']],
    [['report', 'networth', {}]],
  ])('includes %j', (queryKey) => {
    expect(isVaultDerived({ queryKey })).toBe(true)
  })

  it.each([
    [['update-status']],
    [['security-state', 'x']],
    [['market-rate', 'USD', 'EUR', 'now']],
    [['fx-table']],
    [['crypto', 'candles', 'BTC', 1440, 100]],
    [['calc-invest', 'compare', {}]],
    [['automation-dates', {}]],
  ])('excludes %j', (queryKey) => {
    expect(isVaultDerived({ queryKey })).toBe(false)
  })
})

describe('invalidateVaultData', () => {
  it('marks vault queries stale and leaves the independent ones', async () => {
    const client = new QueryClient()
    client.setQueryData(['utilities'], [1])
    client.setQueryData(['fx-table'], {})
    await invalidateVaultData(client)
    expect(client.getQueryState(['utilities'])?.isInvalidated).toBe(true)
    expect(client.getQueryState(['fx-table'])?.isInvalidated).toBe(false)
  })
})
