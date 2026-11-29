import { describe, expect, it } from 'vitest'

import { goalNeedPerMonth } from './goal-need'

const NOVEMBER = new Date(2026, 10, 27)

describe('goalNeedPerMonth', () => {
  it('spreads what is left over the months to the deadline, both counted', () => {
    expect(goalNeedPerMonth(180000, 48000, '2027-07-01', NOVEMBER)).toBeCloseTo(132000 / 9)
  })
  it('takes at least one month and nothing once held', () => {
    expect(goalNeedPerMonth(1000, 0, '2026-01-01', NOVEMBER)).toBe(1000)
    expect(goalNeedPerMonth(1000, 2000, '2027-01-01', NOVEMBER)).toBe(0)
  })
  it('is nothing without a deadline or a target', () => {
    expect(goalNeedPerMonth(1000, 0, '', NOVEMBER)).toBeNull()
    expect(goalNeedPerMonth(0, 0, '2027-01-01', NOVEMBER)).toBeNull()
  })
})
