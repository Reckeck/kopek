import { describe, expect, it } from 'vitest'

import { topupClosed, topupClosedSince, topupModeOf, topupMonthsTo, topupUntil } from './deposit-topup'

describe('Q99 deposit top-up window', () => {
  it('reads the mode from the stored months', () => {
    expect(topupModeOf(null)).toBe('any')
    expect(topupModeOf(undefined)).toBe('any')
    expect(topupModeOf(0)).toBe('none')
    expect(topupModeOf(3)).toBe('until')
  })

  it('turns months into the last day and back', () => {
    expect(topupUntil({ opened_at: '2026-01-31', topup_months: 1 })).toBe('2026-02-28')
    expect(topupUntil({ opened_at: '2026-01-10', topup_months: 0 })).toBe('2026-01-10')
    expect(topupUntil({ opened_at: null, topup_months: 1 })).toBeNull()
    expect(topupUntil({ opened_at: '2026-01-10' })).toBeNull()
    expect(topupMonthsTo('2026-01-10', '2026-02-10')).toBe(1)
    expect(topupMonthsTo('2026-01-10', '2026-04-08')).toBe(3)
    expect(topupMonthsTo('2026-01-10', '2026-01-12')).toBe(1)
  })

  it('is closed only after the last day', () => {
    const terms = { opened_at: '2026-01-10', topup_months: 1 }
    expect(topupClosed(terms, '2026-02-10')).toBe(false)
    expect(topupClosed(terms, '2026-02-11')).toBe(true)
    expect(topupClosed({ opened_at: '2026-01-10', topup_months: null }, '2030-01-01')).toBe(false)
    expect(topupClosedSince({ opened_at: '2026-01-31', topup_months: 1 })).toBe('2026-03-01')
    expect(topupClosedSince({ opened_at: '2026-01-10', topup_months: null })).toBeNull()
  })
})
