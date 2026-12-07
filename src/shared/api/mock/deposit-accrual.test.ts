import { describe, expect, it } from 'vitest'

import { mockInterestBetween } from './deposit-accrual'

const RUB = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
const topup = (timestamp: string, amount: string, storeId = 'savings') =>
  ({
    topup: { meta: { id: timestamp, timestamp }, store_id: storeId, asset: RUB, amount, fee: null, parts: [] },
  }) as unknown as Transaction
const account = (from: string) => ({ storeId: 'savings', symbol: 'rub', rates: [{ from, rate: '18.25' }] })

// The same cases as the core's `an_account_opened_mid_year_accrues_only_from_its_opening`: 50 ₽ a day.
describe('mockInterestBetween', () => {
  it('counts only the days the money was on the account', () => {
    const opened = [topup('2026-12-07T09:00:00', '100000')]
    expect(mockInterestBetween(opened, account('2026-01-01'), '2026-12-01', '2026-12-09')).toBe(150)
    expect(mockInterestBetween(opened, account('2026-01-01'), '2026-01-01', '2026-12-09')).toBe(150)
  })

  it('counts only the days a rate was in force', () => {
    const old = [topup('2026-01-01T09:00:00', '100000')]
    expect(mockInterestBetween(old, account('2026-12-07'), '2026-01-01', '2026-12-09')).toBe(150)
  })

  it('earns the whole span on money that was there before it, and nothing on another account', () => {
    const old = [topup('2025-06-01T09:00:00', '100000'), topup('2026-01-05T09:00:00', '5000', 'other')]
    expect(mockInterestBetween(old, account('2025-01-01'), '2026-01-01', '2026-01-31')).toBe(1550)
  })
})
