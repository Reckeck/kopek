import { describe, expect, it } from 'vitest'

import { topupMarks, topupTooLong } from './deposit-topup'

const reason = (since: string) => `closed since ${since}`
const deposit = (id: string, topup_months?: number | null, opened_at: string | null = '2026-08-29') => ({
  id,
  deposit: {
    opened_at,
    topup_months,
    term_months: 12,
    rates: [],
    capitalization: 'monthly' as const,
    auto_accrue: false,
    pds: null,
  },
})

describe('Q106 a deposit closed for top-ups in a money-in picker', () => {
  it('marks it disabled once the day is past the window, with the day it closed', () => {
    const stores = [deposit('cushion', 1)]
    expect(topupMarks(stores, '2026-09-29', reason)).toEqual({})
    expect(topupMarks(stores, '2026-08-29', reason)).toEqual({})
    expect(topupMarks(stores, '2026-09-30', reason)).toEqual({ cushion: { disabled: 'closed since 2026-09-30' } })
  })

  it('«Без пополнений» takes money only on the opening day', () => {
    const stores = [deposit('fixed', 0)]
    expect(topupMarks(stores, '2026-08-29', reason)).toEqual({})
    expect(topupMarks(stores, '2026-08-30', reason)).toEqual({ fixed: { disabled: 'closed since 2026-08-30' } })
  })

  it('leaves wallets without a window or without terms alone', () => {
    const stores = [deposit('open', null), deposit('undated', 1, null), { id: 'card', deposit: null }, { id: 'cash' }]
    expect(topupMarks(stores, '2030-01-01', reason)).toEqual({})
  })
})

describe('Q106 the top-up window fits the term', () => {
  it('is too long only when both are set and the window outlasts the term', () => {
    expect(topupTooLong(13, 12)).toBe(true)
    expect(topupTooLong(12, 12)).toBe(false)
    expect(topupTooLong(0, 12)).toBe(false)
    expect(topupTooLong(24, null)).toBe(false)
    expect(topupTooLong(null, 12)).toBe(false)
  })
})
