import { describe, expect, it } from 'vitest'

import { groupOf, moveInGroup, newestRate, rateRows, ratesSummary, readsInverted } from './rates'

const row = (currency: string, extra: Partial<FxRow> = {}): FxRow => ({
  currency,
  per_base: '1',
  in_base: '90',
  updated_at: '2026-11-27T10:00:00Z',
  tracked: false,
  crypto: false,
  favorite: true,
  change_pct: '0.5',
  ...extra,
})
const table: FxTable = {
  base: 'rub',
  rows: [
    row('usd'),
    row('btc', { crypto: true, in_base: '8000000', updated_at: '2026-11-27T12:00:00Z', change_pct: null }),
  ],
}

describe('rates', () => {
  it('groups by the table first, then by the coin catalog', () => {
    const coins = new Set(['btc', 'eth', 'usdt'])
    expect(groupOf('usd', table, coins)).toBe('fiat')
    expect(groupOf('btc', table, coins)).toBe('crypto')
    expect(groupOf('eth', table, coins)).toBe('crypto')
    expect(groupOf('thb', table, coins)).toBe('fiat')
  })

  it('reads the rate, the change and the time; the base is one', () => {
    expect(rateRows(['rub', 'usd', 'thb'], table)).toEqual([
      { code: 'rub', inBase: '1', perBase: '1', changePct: null, updatedAt: null },
      { code: 'usd', inBase: '90', perBase: '1', changePct: '0.5', updatedAt: '2026-11-27T10:00:00Z' },
      { code: 'thb', inBase: null, perBase: null, changePct: null, updatedAt: null },
    ])
    const cheap = { code: 'rub', inBase: '0.0105', perBase: '95.2', changePct: null, updatedAt: null }
    expect(readsInverted(cheap)).toBe(true)
    expect(readsInverted({ ...cheap, inBase: '90' })).toBe(false)
    expect(newestRate(rateRows(['usd', 'btc'], table))).toBe('2026-11-27T12:00:00Z')
    expect(newestRate([])).toBeNull()
  })

  it('moves a code within its group and leaves the other group in place', () => {
    const isCoin = (code: string) => ['btc', 'eth'].includes(code)
    const codes = ['usd', 'btc', 'eur', 'eth', 'thb']
    expect(moveInGroup(codes, 'eur', -1, (code) => !isCoin(code))).toEqual(['eur', 'btc', 'usd', 'eth', 'thb'])
    expect(moveInGroup(codes, 'btc', 1, isCoin)).toEqual(['usd', 'eth', 'eur', 'btc', 'thb'])
    expect(moveInGroup(codes, 'usd', -1, (code) => !isCoin(code))).toEqual(codes)
    expect(moveInGroup(codes, 'thb', 1, (code) => !isCoin(code))).toEqual(codes)
  })

  it('sums the list up for the settings row', () => {
    expect(ratesSummary(['usd', 'eur', 'btc'])).toBe('USD, EUR, BTC')
    expect(ratesSummary(['usd', 'eur', 'btc', 'thb', 'gel'])).toBe('USD, EUR, BTC +2')
    expect(ratesSummary([])).toBe('')
  })
})
