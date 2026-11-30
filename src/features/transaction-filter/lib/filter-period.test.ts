import { describe, expect, it } from 'vitest'

import {
  dayPeriodLabel,
  filterMonths,
  forPeriodFilter,
  forPeriodMonths,
  isDayPeriod,
  monthsFilter,
} from './filter-period'

const now = new Date(2026, 10, 18)

describe('filter period', () => {
  it('reads no period as all time and back', () => {
    const all = filterMonths({ from: null, to: null }, now)
    expect(monthsFilter(all, now)).toEqual({ from: null, to: null })
  })

  it('turns months into the first and last day', () => {
    expect(monthsFilter({ from: '2026-02', to: '2026-02' }, now)).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(filterMonths({ from: '2026-11-03', to: '2026-11-20' }, now)).toEqual({ from: '2026-11', to: '2026-11' })
  })

  it('tells a period of days from whole months', () => {
    expect(isDayPeriod({ from: '2026-03-01', to: '2026-06-30' })).toBe(false)
    expect(isDayPeriod({ from: null, to: null })).toBe(false)
    expect(isDayPeriod({ from: '2026-03-12', to: '2026-06-30' })).toBe(true)
    expect(isDayPeriod({ from: '2026-11-01', to: '2026-11-12' })).toBe(true)
    expect(dayPeriodLabel({ from: '2026-03-12', to: '2026-06-04' }, 'ru')).toBe('12 мар – 4 июн')
    expect(dayPeriodLabel({ from: '2026-03-01', to: '2026-03-31' }, 'ru')).toBe('')
  })

  it('turns «За период» months into the span the core takes, «All time» into none', () => {
    expect(forPeriodFilter({ from: '2026-10', to: '2026-10' }, now)).toEqual({ from: '2026-10-01', to: '2026-10-31' })
    expect(forPeriodFilter(filterMonths({ from: null, to: null }, now), now)).toBeNull()
    expect(forPeriodMonths({ period: { from: '2026-10-01', to: '2026-11-30' } })).toEqual({
      from: '2026-10',
      to: '2026-11',
    })
    expect(forPeriodMonths({ period: null })).toBeNull()
  })
})
