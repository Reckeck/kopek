import { describe, expect, it } from 'vitest'

import { billDueDate, billPeriodOf, shiftPeriod } from './utility-period'

describe('utility period', () => {
  it('bills the month before today', () => {
    expect(billPeriodOf(new Date(2026, 10, 27))).toBe('2026-10')
    expect(billPeriodOf(new Date(2026, 0, 5))).toBe('2025-12')
  })

  it('shifts a month across a year', () => {
    expect(shiftPeriod('2026-12', 1)).toBe('2027-01')
    expect(shiftPeriod('2026-01', -12)).toBe('2025-01')
  })

  it('is due on the pay day of the next month, inside a short month', () => {
    expect(billDueDate('2026-10', 20)).toBe('2026-11-20')
    expect(billDueDate('2027-01', 31)).toBe('2027-02-28')
    expect(billDueDate('2026-10', null)).toBeNull()
  })
})
