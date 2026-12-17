import { describe, expect, it } from 'vitest'

import { billDueDate, currentPeriodOf, defaultBillPeriod, previousPeriodOf, shiftPeriod } from './utility-period'

describe('utility period', () => {
  it('ends the months at the month of today, December included', () => {
    expect(currentPeriodOf(new Date(2026, 11, 17))).toBe('2026-12')
    expect(currentPeriodOf(new Date(2026, 0, 5))).toBe('2026-01')
  })

  it('names the month before today across a year', () => {
    expect(previousPeriodOf(new Date(2026, 10, 27))).toBe('2026-10')
    expect(previousPeriodOf(new Date(2026, 0, 5))).toBe('2025-12')
  })

  it('opens on the month before while it has a line to pay, else on the current one', () => {
    const today = new Date(2026, 11, 17)
    expect(defaultBillPeriod(today, undefined)).toBe('2026-11')
    expect(defaultBillPeriod(today, { lines: [{ paid: '10' }, { paid: '0' }] })).toBe('2026-11')
    expect(defaultBillPeriod(today, { lines: [{ paid: '10' }, { paid: '5' }] })).toBe('2026-12')
    expect(defaultBillPeriod(today, { lines: [] })).toBe('2026-12')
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
