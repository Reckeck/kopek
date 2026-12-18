import { describe, expect, it } from 'vitest'

import { compareMonths, type MonthReports } from './month-compare'

const month = (fixed: number, daily: number, rows: [string, number][]): MonthReports => ({
  cashflow: { total: { fixed: String(fixed), daily: String(daily) } } as unknown as CashflowReport,
  categories: {
    groups: [
      {
        group: 'daily',
        rows: rows.map(([key, total]) => ({ key, total: String(total) })),
      },
    ],
  } as unknown as CategoriesReport,
})

describe('compareMonths', () => {
  it('puts the totals first, then the categories of either month, biggest first', () => {
    const rows = compareMonths(
      month(500, 300, [
        ['food', 200],
        ['gym', 100],
      ]),
      month(500, 450, [
        ['food', 250],
        ['taxi', 200],
      ]),
    )
    expect(rows).toEqual([
      { kind: 'total', key: 'fixed', first: 500, second: 500, diff: 0 },
      { kind: 'total', key: 'daily', first: 300, second: 450, diff: 150 },
      { kind: 'category', key: 'food', first: 200, second: 250, diff: 50 },
      { kind: 'category', key: 'taxi', first: 0, second: 200, diff: 200 },
      { kind: 'category', key: 'gym', first: 100, second: 0, diff: -100 },
    ])
  })

  it('shows zero differences for the same month twice', () => {
    const same = month(500, 300, [['food', 200]])
    expect(compareMonths(same, same).every((row) => row.diff === 0)).toBe(true)
  })

  it('does not crash on a month without reports', () => {
    const rows = compareMonths({ categories: null, cashflow: null }, month(1, 2, []))
    expect(rows.map((row) => row.diff)).toEqual([1, 2])
  })
})
