import { describe, expect, it } from 'vitest'

import { WHERE_LIMIT, whereShares } from './review-where'

const row = (key: string, total: number): CategoryRow => ({
  key,
  group: 'daily',
  cells: [String(total)],
  total: String(total),
  average: String(total),
  share: '0',
  delta_pct: null,
  unpriced: 0,
})

const daily = (...rows: CategoryRow[]): CategoriesReport =>
  ({ groups: [{ group: 'daily', rows, totals: [], total: '0' }] }) as unknown as CategoriesReport

const sumOf = (values: number[]) => values.reduce((sum, value) => sum + value, 0)

describe('whereShares', () => {
  it('lists the categories biggest first with their share of the spending', () => {
    expect(whereShares(daily(row('taxi', 25), row('food', 75)))).toEqual([
      { key: 'food', total: 75, pct: 75 },
      { key: 'taxi', total: 25, pct: 25 },
    ])
  })

  it('keeps the top five and puts the rest into «Прочее»', () => {
    const keys = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
    const shares = whereShares(daily(...keys.map((key, index) => row(key, 70 - index * 10)))) ?? []
    expect(shares).toHaveLength(WHERE_LIMIT + 1)
    expect(shares.map((share) => share.key)).toEqual(['a', 'b', 'c', 'd', 'e', null])
    expect(shares.at(-1)?.total).toBe(30)
  })

  it('rounds the percentages so they add up to 100', () => {
    const shares = whereShares(daily(row('a', 1), row('b', 1), row('c', 1))) ?? []
    expect(sumOf(shares.map((share) => share.pct))).toBe(100)
    expect(shares.map((share) => share.pct).sort()).toEqual([33, 33, 34])
  })

  it('leaves out the categories that spent nothing or gave back more', () => {
    expect(whereShares(daily(row('food', 100), row('refund', -20), row('none', 0)))?.map((share) => share.key)).toEqual(
      ['food'],
    )
  })

  it('is null without spending', () => {
    expect(whereShares(null)).toBeNull()
    expect(whereShares(daily(row('none', 0)))).toBeNull()
  })
})
