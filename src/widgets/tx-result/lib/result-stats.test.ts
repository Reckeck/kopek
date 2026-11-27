import { describe, expect, it } from 'vitest'

import { monthKeys, resultStats } from './result-stats'

describe('monthKeys', () => {
  it('lists the months of a range across a year end', () => {
    expect(monthKeys('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
  })
})

describe('resultStats', () => {
  const entries = [
    { date: '2026-11-17', value: -890, where: 'Яндекс Go' },
    { date: '2026-11-09', value: -1120, where: 'Ситимобил' },
    { date: '2026-07-04', value: -2300, where: 'Яндекс Go' },
    { date: '2026-07-01', value: null, where: '' },
  ]

  it('sums the priced operations and averages them per operation and per month of the range', () => {
    const stats = resultStats(entries, { from: '2026-01', to: '2026-11' })
    expect(stats.count).toBe(4)
    expect(stats.sum).toBe(-4310)
    expect(stats.perOp).toBe(-4310 / 4)
    expect(stats.perMonth).toBe(-4310 / 11)
    expect(stats.months).toHaveLength(11)
    expect(stats.months[6]).toEqual({ key: '2026-07', total: -2300, count: 2 })
    expect(stats.months[0]).toEqual({ key: '2026-01', total: 0, count: 0 })
  })

  it('finds the largest operation and the most frequent place', () => {
    const stats = resultStats(entries, null)
    expect(stats.largest).toEqual({ value: -2300, date: '2026-07-04' })
    expect(stats.frequent).toEqual({ label: 'Яндекс Go', count: 2 })
    expect(stats.months.map((month) => month.key)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11'])
  })

  it('has no months, largest or place without operations', () => {
    const stats = resultStats([], null)
    expect(stats).toMatchObject({ count: 0, sum: 0, perOp: 0, perMonth: 0, months: [], largest: null, frequent: null })
  })
})
