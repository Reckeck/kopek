import { describe, expect, it } from 'vitest'

import { categoryTotals, reviewChanges } from './review-changes'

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

const report = (groups: { group: CategoryGroup | null; rows: CategoryRow[] }[]): CategoriesReport =>
  ({ groups: groups.map((block) => ({ ...block, totals: [], total: '0' })) }) as unknown as CategoriesReport

const daily = (...rows: CategoryRow[]) => report([{ group: 'daily', rows }])

describe('categoryTotals', () => {
  it('sums the spending groups by key, skipping subcategories, income and savings', () => {
    const totals = categoryTotals(
      report([
        { group: 'fixed', rows: [row('rent', 500), row('sub', 10, { parent: 'rent' })] },
        { group: 'daily', rows: [row('rent', 5), row('food', 100)] },
        { group: 'income', rows: [row('salary', 9000)] },
      ]),
    )
    expect([...totals]).toEqual([
      ['rent', 505],
      ['food', 100],
    ])
  })
})

describe('reviewChanges', () => {
  it('joins the categories of either period with was, now, delta and percent', () => {
    const changes = reviewChanges(daily(row('food', 150), row('taxi', 40)), daily(row('food', 100), row('gym', 30)))
    expect(changes).toEqual([
      { key: 'food', was: 100, now: 150, delta: 50, deltaPct: 50 },
      { key: 'taxi', was: 0, now: 40, delta: 40, deltaPct: null },
      { key: 'gym', was: 30, now: 0, delta: -30, deltaPct: -100 },
    ])
  })

  it('sorts by the absolute change and keeps five', () => {
    const now = daily(...['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((key, index) => row(key, 100 + index * 10)))
    const before = daily(...['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((key) => row(key, 100)))
    const changes = reviewChanges(now, before) ?? []
    expect(changes.map((change) => change.key)).toEqual(['g', 'f', 'e', 'd', 'c'])
  })

  it('leaves out the categories that did not move', () => {
    expect(reviewChanges(daily(row('food', 100)), daily(row('food', 100)))).toEqual([])
  })

  it('is null when the previous period has no spending', () => {
    expect(reviewChanges(daily(row('food', 100)), null)).toBeNull()
    expect(reviewChanges(daily(row('food', 100)), daily())).toBeNull()
    expect(reviewChanges(daily(row('food', 100)), daily(row('food', 0)))).toBeNull()
  })
})
