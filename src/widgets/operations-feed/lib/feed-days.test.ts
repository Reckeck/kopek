import { describe, expect, it } from 'vitest'

import { entryNet, feedDays, totalSums } from './feed-days'
import { mergeEntries } from '@/entities/transaction'

const spend = (id: string, stamp: string, amount: number, priced = true) =>
  ({
    payment: {
      meta: { id, timestamp: stamp, categories: [] },
      store_id: 'card',
      asset: { symbol: 'USD' },
      amount: String(amount),
      price: priced ? { price_usd: '1' } : null,
      fee: null,
      to: { raw: 'Shop' },
    },
  }) as unknown as Transaction

const net = (fxPerUsd: number, storeId: string | null = null) =>
  entryNet({ fxPerUsd, rootOf: (id) => id, storeId, baseCurrency: 'usd' })
const entries = (rows: Transaction[], purchases: CardPurchaseRow[] = []) => mergeEntries(rows, purchases)
const purchase = (id: string, stamp: string, value: string | undefined) =>
  ({ event_id: id, time: stamp, value, value_base: value, currency: 'usd' }) as unknown as CardPurchaseRow
const ROWS = [
  spend('a', '2026-12-05T10:00:00', 10),
  spend('b', '2026-12-05T09:00:00', 5),
  spend('c', '2026-12-02T09:00:00', 7),
  spend('d', '2026-11-30T09:00:00', 3),
  spend('e', '2026-11-30T08:00:00', 4),
]

describe('feedDays', () => {
  it('puts the drawn rows under their days, each with the day’s whole total', () => {
    const days = feedDays(entries(ROWS.slice(0, 3)), 3, 3, net(2))
    expect(days.map((day) => [day.date, day.rows.length])).toEqual([
      ['2026-12-05', 2],
      ['2026-12-02', 1],
    ])
    expect(days.map((day) => day.total?.amount)).toEqual([-30, -14])
    expect(days.every((day) => day.month === null)).toBe(true)
  })

  it('counts a day whole even when only part of its rows is drawn', () => {
    const [day] = feedDays(entries(ROWS), 1, 5, net(1))
    expect(day.rows.length).toBe(1)
    expect(day.total?.amount).toBe(-15)
  })

  it('gives no total for the last loaded day while the feed has more to load', () => {
    const days = feedDays(entries(ROWS.slice(0, 4)), 4, 5, net(1))
    expect(days.map((day) => day.total?.amount ?? null)).toEqual([-15, -7, null])
  })

  it('opens each month with its total once the rows span months', () => {
    const rows = [...ROWS, spend('f', '2026-11-12T08:00:00', 6)]
    const days = feedDays(entries(rows), 6, 6, net(1))
    expect(days.map((day) => day.month?.key ?? null)).toEqual(['2026-12', null, '2026-11', null])
    expect(days[0].month?.total?.amount).toBe(-22)
    expect(days[2].month?.total?.amount).toBe(-13)
  })

  it('gives a month of one day no header of its own', () => {
    const days = feedDays(entries(ROWS), 5, 5, net(1))
    expect(days.map((day) => day.month?.key ?? null)).toEqual(['2026-12', null, null])
  })

  it('marks a total that leaves an unpriced operation out', () => {
    const [day] = feedDays(
      entries([spend('a', '2026-12-05T10:00:00', 10), spend('b', '2026-12-05T09:00:00', 5, false)]),
      2,
      2,
      net(1),
    )
    expect(day.total).toMatchObject({ amount: -10, partial: true })
  })

  it('counts a card purchase in its day, a refund back, and one without a rate apart', () => {
    const days = feedDays(
      entries(ROWS.slice(0, 2), [
        purchase('p', '2026-12-05T12:00:00', '36.5'),
        purchase('r', '2026-12-04T12:00:00', '-20'),
        purchase('u', '2026-12-04T11:00:00', undefined),
      ]),
      5,
      5,
      net(1),
    )
    expect(days.map((day) => [day.date, day.rows.length, day.total?.amount, day.total?.partial])).toEqual([
      ['2026-12-05', 3, -51.5, false],
      ['2026-12-04', 2, 20, true],
    ])
  })
})

/** Positive `amount` is money in (a top-up), negative money out (a payment). */
const move = (id: string, stamp: string, store: string, symbol: string, amount: number, priced = true) => {
  const body = {
    meta: { id, timestamp: stamp, categories: [] },
    store_id: store,
    asset: { symbol },
    amount: String(Math.abs(amount)),
    price: priced ? { price_usd: '1' } : null,
    fee: null,
  }
  return (amount < 0 ? { payment: { ...body, to: { raw: 'Shop' } } } : { topup: body }) as unknown as Transaction
}

describe('feedDays: sums in each currency', () => {
  it('keeps one signed sum per currency, the base currency first, then by size', () => {
    const rows = [
      move('a', '2026-12-05T10:00:00', 'card', 'RUB', -1200),
      move('b', '2026-12-05T09:00:00', 'card', 'EUR', 5),
      move('c', '2026-12-05T08:00:00', 'card', 'USD', 50),
      move('d', '2026-12-05T07:00:00', 'card', 'EUR', 10),
    ]
    const [day] = feedDays(entries(rows), 4, 4, net(1))
    expect(day.total && totalSums(day.total, 'usd')).toEqual([
      { currency: 'usd', amount: 50 },
      { currency: 'rub', amount: -1200 },
      { currency: 'eur', amount: 15 },
    ])
  })

  it('counts a native sum without a price and leaves `partial` to the base value', () => {
    const [day] = feedDays(entries([move('a', '2026-12-05T10:00:00', 'card', 'RUB', -300, false)]), 1, 1, net(1))
    expect(day.total?.currencies).toEqual([{ currency: 'rub', amount: -300 }])
    expect(day.total?.partial).toBe(true)
  })

  it('narrows to a store like the base total', () => {
    const rows = [
      move('a', '2026-12-05T10:00:00', 'card', 'RUB', -100),
      move('b', '2026-12-05T09:00:00', 'cash', 'EUR', 5),
    ]
    const [day] = feedDays(entries(rows), 2, 2, net(1, 'card'))
    expect(day.total?.currencies).toEqual([{ currency: 'rub', amount: -100 }])
  })

  it('counts a card purchase in its own currency, else in the base one', () => {
    const own = { ...purchase('p', '2026-12-05T12:00:00', '36.5'), price: '1200', price_currency: 'THB', refund: false }
    const plain = { ...purchase('q', '2026-12-05T11:00:00', '4'), refund: false }
    const [day] = feedDays(entries([], [own as CardPurchaseRow, plain as CardPurchaseRow]), 2, 2, net(1))
    expect(day.total && totalSums(day.total, 'usd')).toEqual([
      { currency: 'usd', amount: -4 },
      { currency: 'thb', amount: -1200 },
    ])
  })

  it('shows the plain base total for a day in the base currency, per-currency sums otherwise', () => {
    const base = feedDays(entries(ROWS.slice(0, 1)), 1, 1, net(1))[0].total
    expect(base && totalSums(base, 'usd')).toBeNull()
    const mixed = feedDays(
      entries([
        move('a', '2026-12-05T10:00:00', 'card', 'RUB', -1200),
        move('b', '2026-12-05T09:00:00', 'card', 'USD', 50),
      ]),
      2,
      2,
      net(1),
    )[0].total
    expect(mixed && totalSums(mixed, 'usd')?.map((sum) => sum.currency)).toEqual(['usd', 'rub'])
  })
})
