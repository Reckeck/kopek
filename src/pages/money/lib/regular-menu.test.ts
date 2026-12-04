import { describe, expect, it } from 'vitest'

import { regularRows, regularTotal } from './regular-menu'

const item = (id: string, nextAt: string | null, amount: string, symbol?: string) =>
  ({ id, name: id, next_at: nextAt, amount, asset: symbol ? { symbol } : null }) as unknown as MineItem

describe('regularRows', () => {
  it('sorts by day and marks what already ran this month', () => {
    const rows = regularRows(
      [
        item('rent', '2026-12-16T09:00:00', '-45000'),
        item('net', '2027-01-05T09:00:00', '-600'),
        item('none', null, '-1'),
      ],
      '2026-12',
    )
    expect(rows.map((row) => [row.item.id, row.day, row.paid])).toEqual([
      ['net', 5, true],
      ['rent', 16, false],
    ])
  })

  it('tells an income from a payment', () => {
    expect(regularRows([item('pay', '2026-12-25T09:00:00', '150000')], '2026-12')[0].income).toBe(true)
  })
})

describe('regularTotal', () => {
  it('sums the payments in the page currency only', () => {
    const rows = regularRows(
      [
        item('rent', '2026-12-16T09:00:00', '-45000', 'USD'),
        item('net', '2026-12-25T09:00:00', '-600', 'EUR'),
        item('pay', '2026-12-25T09:00:00', '150000', 'USD'),
      ],
      '2026-12',
    )
    expect(regularTotal(rows, 'usd')).toEqual({ count: 2, sum: 45000, currency: 'usd', other: 1 })
  })

  it('adds them in their own currency when all share one that is not the page one', () => {
    const rows = regularRows(
      [item('rent', '2026-12-16T09:00:00', '-45000', 'RUB'), item('net', '2026-12-25T09:00:00', '-600', 'RUB')],
      '2026-12',
    )
    expect(regularTotal(rows, 'USD')).toEqual({ count: 2, sum: 45600, currency: 'RUB', other: 0 })
  })
})
