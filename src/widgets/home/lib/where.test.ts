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
  it('puts the overrun past the limit tick and lists the over categories', () => {
    const where = buildWhere([
      status('t', 'total', '86000', '63200', '0.73'),
      status('a', { category: 'cafe' }, '8000', '10000', '1.25'),
      status('b', { category: 'food' }, '20000', '10000', '0.5'),
    ])
    expect(where.total).toEqual({ spent: 63200, limit: 86000, currency: 'rub' })
    expect(where.rows.map((row) => row.category)).toEqual(['cafe', 'food'])
    const [cafe, food] = where.rows
    expect(cafe.marker).toBe(80)
    expect(cafe.fill).toBe(80)
    expect(cafe.overrun).toBe(20)
    expect(food).toMatchObject({ over: false, fill: 50, marker: 100, overrun: 0 })
    expect(where.overNames).toEqual(['cafe'])
  })

  it('has no total without a total limit', () => {
    expect(buildWhere([]).total).toBeNull()
  })
})
