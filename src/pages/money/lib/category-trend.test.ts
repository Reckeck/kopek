import { describe, expect, it } from 'vitest'

import { categoryTrends, median, trendOf } from './category-trend'

describe('trendOf', () => {
  it('reads a steady rise as percent of the median a month', () => {
    const trend = trendOf([100, 110, 120, 130, 140, 150])
    expect(trend.kind).toBe('up')
    expect(trend.pct).toBeCloseTo(8, 0)
  })

  it('reads a fall, a level line and a single big month', () => {
    expect(trendOf([150, 140, 130, 120, 110, 100]).kind).toBe('down')
    expect(trendOf([100, 101, 99, 100, 102, 100])).toEqual({ kind: 'flat', pct: null })
    expect(trendOf([0, 0, 900, 0, 50, 0])).toEqual({ kind: 'one_off', pct: null })
  })

  it('looks at the last six months only and needs three', () => {
    expect(trendOf([900, 0, 0, 100, 100, 100, 100, 100, 100]).kind).toBe('flat')
    expect(trendOf([100, 200]).kind).toBe('none')
    expect(trendOf([0, 0, 0, 0]).kind).toBe('none')
  })
})

describe('median', () => {
  it('is the middle value, or the mean of the two middle ones', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 2, 3])).toBe(2.5)
    expect(median([])).toBeNull()
  })
})

describe('categoryTrends', () => {
  const row = (key: string, cells: number[], parent?: string) => ({
    key,
    parent,
    cells: cells.map(String),
    total: String(cells.reduce((sum, value) => sum + value, 0)),
  })
  const report = {
    meta: { months: ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'] },
    groups: [
      { group: 'income', rows: [row('salary', [0, 9, 9, 9, 9, 9])] },
      { group: 'fixed', rows: [row('rent', [0, 100, 100, 100, 100, 100])] },
      {
        group: 'daily',
        rows: [
          row('groceries', [0, 100, 120, 140, 160, 90]),
          row('veg', [0, 10, 10, 10, 10, 10], 'groceries'),
          row('clothes', [0, 0, 500, 0, 20, 0]),
          row('unused', [0, 0, 0, 0, 0, 0]),
        ],
      },
    ],
  } as unknown as CategoriesReport

  it('lists top-level spending categories from the first month with data, the growing first', () => {
    const rows = categoryTrends(report)
    expect(rows.map((entry) => [entry.key, entry.trend.kind])).toEqual([
      ['groceries', 'up'],
      ['rent', 'flat'],
      ['clothes', 'one_off'],
    ])
    expect(rows[0].cells).toEqual([100, 120, 140, 160, 90])
  })

  it('sets the shown month against the usual one and the one before', () => {
    const groceries = categoryTrends(report)[0]
    expect(groceries).toMatchObject({ current: 90, previous: 160, usual: 130, group: 'daily' })
  })

  it('is empty without a report or without spending', () => {
    expect(categoryTrends(null)).toEqual([])
    expect(categoryTrends({ meta: { months: [] }, groups: [] } as unknown as CategoriesReport)).toEqual([])
  })
})
