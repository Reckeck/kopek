import { describe, expect, it } from 'vitest'

import { feedDays } from './feed-days'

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

const rootOf = (id: string) => id
const ROWS = [
  spend('a', '2026-12-05T10:00:00', 10),
  spend('b', '2026-12-05T09:00:00', 5),
  spend('c', '2026-12-02T09:00:00', 7),
  spend('d', '2026-11-30T09:00:00', 3),
  spend('e', '2026-11-30T08:00:00', 4),
]

describe('feedDays', () => {
  it('puts the drawn rows under their days, each with the day’s whole total', () => {
    const days = feedDays(ROWS.slice(0, 3), 3, 3, 2, rootOf)
    expect(days.map((day) => [day.date, day.rows.length])).toEqual([
      ['2026-12-05', 2],
      ['2026-12-02', 1],
    ])
    expect(days.map((day) => day.total?.amount)).toEqual([-30, -14])
    expect(days.every((day) => day.month === null)).toBe(true)
  })

  it('counts a day whole even when only part of its rows is drawn', () => {
    const [day] = feedDays(ROWS, 1, 5, 1, rootOf)
    expect(day.rows.length).toBe(1)
    expect(day.total?.amount).toBe(-15)
  })

  it('gives no total for the last loaded day while the feed has more to load', () => {
    const days = feedDays(ROWS.slice(0, 4), 4, 5, 1, rootOf)
    expect(days.map((day) => day.total?.amount ?? null)).toEqual([-15, -7, null])
  })

  it('opens each month with its total once the rows span months', () => {
    const rows = [...ROWS, spend('f', '2026-11-12T08:00:00', 6)]
    const days = feedDays(rows, 6, 6, 1, rootOf)
    expect(days.map((day) => day.month?.key ?? null)).toEqual(['2026-12', null, '2026-11', null])
    expect(days[0].month?.total?.amount).toBe(-22)
    expect(days[2].month?.total?.amount).toBe(-13)
  })

  it('gives a month of one day no header of its own', () => {
    const days = feedDays(ROWS, 5, 5, 1, rootOf)
    expect(days.map((day) => day.month?.key ?? null)).toEqual(['2026-12', null, null])
  })

  it('marks a total that leaves an unpriced operation out', () => {
    const [day] = feedDays(
      [spend('a', '2026-12-05T10:00:00', 10), spend('b', '2026-12-05T09:00:00', 5, false)],
      2,
      2,
      1,
      rootOf,
    )
    expect(day.total).toEqual({ amount: -10, partial: true })
  })
})
