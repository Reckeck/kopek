import { describe, expect, it } from 'vitest'

import {
  addDays,
  heatLevel,
  monthWeeks,
  moveDay,
  shortSum,
  spanBetween,
  totalOf,
  weekdayOf,
} from './month-calendar.lib'

const thousands = (value: string) => `${value}к`

describe('month calendar', () => {
  it('lays a month out in whole Monday-first weeks with the neighbour days', () => {
    const weeks = monthWeeks('2026-11')
    expect(weeks).toHaveLength(6)
    expect(weeks[0][0]).toBe('2026-10-26')
    expect(weeks[0][6]).toBe('2026-11-01')
    expect(weeks.at(-1)?.[0]).toBe('2026-11-30')
    expect(monthWeeks('2021-02')).toHaveLength(4)
  })

  it('moves the focus by days, weeks and months', () => {
    expect(moveDay('2026-11-30', 'ArrowRight')).toBe('2026-12-01')
    expect(moveDay('2026-11-03', 'ArrowUp')).toBe('2026-10-27')
    expect(moveDay('2026-11-04', 'Home')).toBe('2026-11-02')
    expect(moveDay('2026-11-04', 'End')).toBe('2026-11-08')
    expect(moveDay('2026-03-31', 'PageUp')).toBe('2026-02-28')
    expect(moveDay('2026-03-31', 'Enter')).toBeNull()
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(weekdayOf('2026-11-29')).toBe(6)
  })

  it('heats a day against its allowance, else against the biggest day', () => {
    expect(heatLevel(0, 100, 500)).toBe(0)
    expect(heatLevel(40, 100, 500)).toBe(1)
    expect(heatLevel(100, 100, 500)).toBe(2)
    expect(heatLevel(150, 100, 500)).toBe(3)
    expect(heatLevel(250, 100, 500)).toBe(4)
    expect(heatLevel(250, null, 500)).toBe(2)
  })

  it('sums the month days of a week, planned ones only when asked', () => {
    const cells = {
      '2026-10-31': { value: -5 },
      '2026-11-01': { value: -10 },
      '2026-11-02': { value: 30, planned: true },
    }
    const week = ['2026-10-31', '2026-11-01', '2026-11-02']
    expect(totalOf(week, '2026-11', cells)).toBe(-10)
    expect(totalOf(week, '2026-11', cells, true)).toBe(20)
    expect(totalOf(['2026-11-05'], '2026-11', cells)).toBeNull()
  })

  it('orders a span and shortens sums', () => {
    expect(spanBetween('2026-11-09', '2026-11-03')).toEqual({ from: '2026-11-03', to: '2026-11-09' })
    expect(shortSum(30000, thousands)).toBe('+30к')
    expect(shortSum(-800, thousands)).toBe('−800')
  })
})
