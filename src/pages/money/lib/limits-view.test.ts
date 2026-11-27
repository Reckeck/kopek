import { describe, expect, it } from 'vitest'

import { freeAfterLimits } from './limits-view'

const pool: CalendarPool = { income: '150000', planned_fixed: '40000', savings: '20000' }

describe('freeAfterLimits', () => {
  it('takes the limits and the savings plan from the income', () => {
    expect(freeAfterLimits(pool, 'RUB', { limit: 86000, spent: 0, currency: 'rub' })).toEqual({
      free: 44000,
      income: 150000,
      limits: 86000,
      savings: 20000,
    })
  })

  it('has nothing to say without a pool, limits or one currency', () => {
    expect(freeAfterLimits(null, 'rub', { limit: 1, spent: 0, currency: 'rub' })).toBeNull()
    expect(freeAfterLimits(pool, 'rub', null)).toBeNull()
    expect(freeAfterLimits(pool, 'usd', { limit: 1, spent: 0, currency: 'rub' })).toBeNull()
  })
})
