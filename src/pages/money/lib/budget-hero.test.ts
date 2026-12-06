import { describe, expect, it } from 'vitest'

import { plannedIncome, showsSavingsRate } from './budget-hero'

const pool = (income: string): CalendarPool => ({ income, planned_fixed: '0', savings: '0' })

describe('plannedIncome', () => {
  it('is the pool income while less than it has come in', () => {
    expect(plannedIncome('99000', 'RUB', pool('314166'), 'rub')).toBe('314166')
  })

  it('is nothing once the income has caught up, without a pool, or in another currency', () => {
    expect(plannedIncome('314166', 'RUB', pool('314166'), 'rub')).toBeNull()
    expect(plannedIncome('99000', 'RUB', null, 'rub')).toBeNull()
    expect(plannedIncome('99000', 'RUB', pool('314166'), 'usd')).toBeNull()
  })
})

describe('showsSavingsRate', () => {
  it('hides the rate of the running month while nothing is put aside', () => {
    expect(showsSavingsRate('2026-12', '0', '2026-12')).toBe(false)
    expect(showsSavingsRate('2026-12', '5000', '2026-12')).toBe(true)
  })

  it('keeps it for a closed month', () => {
    expect(showsSavingsRate('2026-11', '0', '2026-12')).toBe(true)
  })
})
