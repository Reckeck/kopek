import { describe, expect, it } from 'vitest'

import { heatLevel, weekdayIndex, weekdayRatio } from './day-heat'

describe('heatLevel', () => {
  it('is 0 for nothing spent and 1–4 by the share of the biggest day', () => {
    expect(heatLevel(0, 100)).toBe(0)
    expect(heatLevel(1, 100)).toBe(1)
    expect(heatLevel(50, 100)).toBe(2)
    expect(heatLevel(100, 100)).toBe(4)
  })
})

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
