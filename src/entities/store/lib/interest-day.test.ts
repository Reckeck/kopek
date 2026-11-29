import { describe, expect, it } from 'vitest'

import { interestDayChoice, interestDayNumber, interestDayOf, interestGap, interestMonth } from './interest-day'

describe('interest day (Q110)', () => {
  it('reads an unset day as the 1st and a special choice as no number', () => {
    expect(interestDayNumber(null)).toBe(1)
    expect(interestDayNumber({ day: 15 })).toBe(15)
    expect(interestDayNumber('last_day')).toBeNull()
    expect(interestDayChoice('opening')).toBe('opening')
    expect(interestDayChoice({ day: 3 })).toBeNull()
  })

  it('keeps the 1st as the default and other days as numbers', () => {
    expect(interestDayOf(1)).toBeNull()
    expect(interestDayOf(31)).toEqual({ day: 31 })
  })

  it('names the month of the day before the payout', () => {
    expect(interestMonth('2026-12-01')).toBe('2026-11')
    expect(interestMonth('2026-11-15')).toBe('2026-11')
    expect(interestMonth('2026-01-01')).toBe('2025-12')
  })

  it('measures the gap between the booked and the real sum', () => {
    expect(interestGap('1000', '970')).toBe(-3)
    expect(interestGap('1000', '1000')).toBeNull()
    expect(interestGap('0', '10')).toBeNull()
  })
})
