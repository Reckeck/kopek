import { describe, expect, it } from 'vitest'

import { ownLimitOf, spendingOverlap, subcategoryTree, whereCategories } from './subcategory-view'

const row = (key: string, total: number, extra: Partial<CategoryRow> = {}): CategoryRow => ({
  key,
  group: 'daily',
  cells: [String(total)],
  total: String(total),
  average: String(total),
  share: '0',
  delta_pct: null,
  unpriced: 0,
  ...extra,
})

const report: CategoriesReport = {
  meta: { currency: 'rub', months: ['2026-11'], real_terms: false, inflation_rate: null, insights: [] },
  groups: [
    {
      group: 'daily',
      rows: [
        row('groceries', 21300, { direct: '2300', children_overlap: true }),
        row('meat', 7900, { parent: 'groceries' }),
        row('water', 1800, { parent: 'groceries' }),
        row('taxi', 3200),
      ],
      totals: ['24500'],
      total: '24500',
      overlap: true,
    },
  ],
  top: [],
  unpriced: { count: 0, days: [], currencies: [] },
}

describe('subcategory tree', () => {
  it('lists the subcategories with their share, then «Без подкатегории»', () => {
    const tree = subcategoryTree(report, 'groceries')
    expect(tree?.lines.map((line) => [line.key, line.amount, line.share])).toEqual([
      ['meat', 7900, 37],
      ['water', 1800, 8],
      ['', 2300, 11],
    ])
    expect(tree?.overlap).toBe(true)
  })

  it('keeps a subcategory a refund took under zero, without a share', () => {
    const rows = [
      row('groceries', 5000, { direct: '0' }),
      row('meat', 7900, { parent: 'groceries' }),
      row('water', -2900, { parent: 'groceries' }),
    ]
    const tree = subcategoryTree({ ...report, groups: [{ ...report.groups[0], rows }] }, 'groceries')
    expect(tree?.lines.map((line) => [line.key, line.amount, line.share])).toEqual([
      ['meat', 7900, 158],
      ['water', -2900, 0],
    ])
  })

  it('is null for a category without subcategories', () => {
    expect(subcategoryTree(report, 'taxi')).toBeNull()
  })

  it('carries a subcategory’s own limit', () => {
    const tree = subcategoryTree(report, 'groceries', (key) =>
      key === 'water' ? { limit: 2000, spent: 1800, currency: 'rub', used: 0.9 } : null,
    )
    expect(tree?.lines.find((line) => line.key === 'water')?.own?.limit).toBe(2000)
  })

  it('builds the where-went rows from the top-level rows', () => {
    expect(whereCategories(report).map((entry) => [entry.key, entry.amount, Boolean(entry.tree)])).toEqual([
      ['groceries', 21300, true],
      ['taxi', 3200, false],
    ])
    expect(spendingOverlap(report)).toBe(true)
  })

  it('finds an own limit by category', () => {
    const budget = {
      id: 'b1',
      active: true,
      target: { category: 'water' },
      period: 'month',
      limit: '2000',
      currency: 'rub',
      warn: true,
    } as Budget
    const status = { spent: '1800' } as BudgetStatus
    expect(ownLimitOf([{ budget, status }], 'water')).toEqual({ limit: 2000, spent: 1800, currency: 'rub', used: 0.9 })
    expect(ownLimitOf([{ budget, status }], 'meat')).toBeNull()
  })
})
