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
      { key: 'food', was: 100, now: 150, delta: 50, deltaPct: 50, children: [] },
      { key: 'taxi', was: 0, now: 40, delta: 40, deltaPct: null, children: [] },
      { key: 'gym', was: 30, now: 0, delta: -30, deltaPct: -100, children: [] },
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

describe('the filter and the subcategories', () => {
  const split = (food: number, water: number, bread: number, rent: number) =>
    report([
      { group: 'fixed', rows: [row('rent', rent, { group: 'fixed' })] },
      {
        group: 'daily',
        rows: [row('food', food), row('water', water, { parent: 'food' }), row('bread', bread, { parent: 'food' })],
      },
    ])

  it('keeps only the chosen group in the totals', () => {
    expect([...categoryTotals(split(100, 30, 20, 500), 'fixed')]).toEqual([['rent', 500]])
    expect([...categoryTotals(split(100, 30, 20, 500), 'daily')]).toEqual([['food', 100]])
  })

  it("lists a parent's subcategories with their own change, the parent keeping the whole", () => {
    const changes = reviewChanges(split(150, 70, 20, 500), split(100, 30, 20, 500), 'daily') ?? []
    expect(changes).toHaveLength(1)
    expect(changes[0]).toMatchObject({ key: 'food', was: 100, now: 150, delta: 50 })
    expect(changes[0].children.map(({ key, was, now }) => ({ key, was, now }))).toEqual([
      { key: 'water', was: 30, now: 70 },
      { key: 'bread', was: 20, now: 20 },
    ])
  })

  it("hides the other group's changes under a filter", () => {
    expect(reviewChanges(split(150, 0, 0, 900), split(100, 0, 0, 500), 'daily')?.map((change) => change.key)).toEqual([
      'food',
    ])
  })
})
