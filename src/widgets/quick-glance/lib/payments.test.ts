import { describe, expect, it } from 'vitest'

import { type GlancePayment, withPurchases } from './payments'

const payment = (id: string, at: string): GlancePayment => ({ id, name: id, day: '', amount: '5', currency: 'usd', at })
const bought = (over: Partial<CardPurchaseRow>) =>
  ({
    event_id: 'p',
    time: '2026-11-12T10:00:00Z',
    value: '36.5',
    currency: 'usd',
    refund: false,
    ...over,
  }) as CardPurchaseRow

describe('withPurchases', () => {
  it('puts the purchases among the last payments, at the shop price, a refund with a minus', () => {
    const rows = withPurchases(
      [payment('a', '2026-11-13T10:00:00Z'), payment('b', '2026-11-01T10:00:00Z')],
      [
        bought({ event_id: 'p1', shop: 'Invented Cafe', price: '1200', price_currency: 'THB' }),
        bought({ event_id: 'p2', time: '2026-11-11T10:00:00Z', value: '-36.5', refund: true }),
      ],
      'Purchase',
      3,
    )
    expect(rows.map((row) => [row.id, row.name, row.amount, row.currency])).toEqual([
      ['a', 'a', '5', 'usd'],
      ['p1', 'Invented Cafe', '1200', 'THB'],
      ['p2', 'Purchase', '-36.5', 'usd'],
    ])
  })
})
