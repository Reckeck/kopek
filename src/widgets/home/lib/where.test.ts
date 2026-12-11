import { describe, expect, it } from 'vitest'

import { buildWhere } from './where'

const status = (id: string, target: BudgetTarget, limit: string, spent: string, used: string) =>
  ({
    budget: { id, active: true, target, limit, currency: 'rub' },
    spent,
    remaining: '0',
    used,
    period_start: '2026-11-01',
    period_end: '2026-11-30',
    not_valued: false,
  }) as unknown as BudgetStatus

describe('buildWhere', () => {
  it('orders by spent and draws every bar on the largest spent or limit', () => {
    const where = buildWhere([
      status('t', 'total', '86000', '63200', '0.73'),
      status('b', { category: 'food' }, '20000', '9000', '0.45'),
      status('a', { category: 'cafe' }, '8000', '10000', '1.25'),
    ])
    expect(where.total).toEqual({ spent: 63200, limit: 86000, currency: 'rub' })
    expect(where.rows.map((row) => row.category)).toEqual(['cafe', 'food'])
    const [cafe, food] = where.rows
    expect(cafe).toMatchObject({ over: true, marker: 40, fill: 40, overrun: 10 })
    expect(food).toMatchObject({ over: false, fill: 45, marker: 100, overrun: 0 })
    expect(where.overNames).toEqual(['cafe'])
  })

  it('draws no bar for a category a refund took under zero, its figure stays', () => {
    const [row] = buildWhere([status('a', { category: 'cafe' }, '8000', '-500', '-0.06')]).rows
    expect(row).toMatchObject({ spent: -500, fill: 0, overrun: 0, over: false })
  })

  it('has no total without a total limit', () => {
    expect(buildWhere([]).total).toBeNull()
  })
})
