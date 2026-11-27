import { describe, expect, it } from 'vitest'

import { weekdayIndex, weekdayRatio } from './day-heat'

describe('weekdayRatio', () => {
  const days = [
    { date: '2026-11-07', spent: 2000 },
    { date: '2026-11-14', spent: 6000 },
    { date: '2026-11-21', spent: 2000 },
    { date: '2026-11-28', spent: 9000 },
    { date: '2026-11-13', spent: 500 },
  ]

  it('compares the day with the mean of the past days of its weekday', () => {
    expect(weekdayIndex('2026-11-14')).toBe(5)
    expect(weekdayRatio(days, '2026-11-14', '2026-11-27')).toBe(3)
  })

  it('has nothing to say without a past day of the weekday that spent', () => {
    expect(weekdayRatio(days, '2026-11-13', '2026-11-27')).toBeNull()
  })
})
