import { describe, expect, it } from 'vitest'

import { categoryHistories, historyFilter, limitFromHistory } from './category-history'

const row = (key: string, cells: number[]): CategoryRow => ({
  key,
  group: 'daily',
  cells: cells.map(String),
  total: '0',
  average: '0',
  share: '0',
  delta_pct: null,
  unpriced: 0,
})
const report = (months: string[], rows: CategoryRow[], income: CategoryRow[] = []): CategoriesReport => ({
  meta: { currency: 'rub', months, real_terms: false, inflation_rate: null, insights: [] },
  groups: [
    { group: 'daily', rows, totals: [], total: '0' },
    { group: 'income', rows: income, totals: [], total: '0' },
  ],
  top: [],
  unpriced: { count: 0, by_currency: [] } as unknown as CategoriesReport['unpriced'],
})

describe('historyFilter', () => {
  it('asks for the three months before and the running one', () => {
    expect(historyFilter('2026-02', 'rub')).toMatchObject({ from: '2025-11', to: '2026-02', currency: 'rub' })
  })
})

describe('categoryHistories', () => {
  it('averages the full months, names the last one and this month so far', () => {
    const months = ['2026-08', '2026-09', '2026-10', '2026-11']
    const histories = categoryHistories(
      report(months, [row('cafe', [9000, 10000, 9200, 9800])], [row('salary', [1, 1, 1, 1])]),
    )
    expect(histories.get('cafe')).toEqual({ average: 9400, lastMonth: 9200, thisMonth: 9800 })
    expect(histories.has('salary')).toBe(false)
  })

  it('counts a month the category had no spending as zero', () => {
    const histories = categoryHistories(report(['2026-10', '2026-11'], [row('cafe', [900, 50])]))
    expect(histories.get('cafe')).toEqual({ average: 300, lastMonth: 900, thisMonth: 50 })
  })

  it('is empty without a report', () => {
    expect(categoryHistories(null).size).toBe(0)
  })
})

describe('limitFromHistory', () => {
  it('rounds up to a hundred past a thousand, to ten past a hundred', () => {
    expect(limitFromHistory(9380)).toBe(9400)
    expect(limitFromHistory(9400)).toBe(9400)
    expect(limitFromHistory(123.4)).toBe(130)
    expect(limitFromHistory(7.2)).toBe(8)
    expect(limitFromHistory(0)).toBe(0)
  })
})
