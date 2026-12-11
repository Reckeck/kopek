import { describe, expect, it } from 'vitest'

import { burnStep, categoryDayAt, categoryGeometry } from './category-chart'
import {
  type CategorySpend,
  burnUp,
  categoryMonths,
  categoryPlaces,
  categorySpends,
  limitCrossed,
  monthChange,
  monthsSummary,
  purchaseSpends,
} from './category-view'

const spend = (date: string, place: string | null, weight: number): CategorySpend => ({ date, place, weight })

function payment(
  id: string,
  at: string,
  amount: string,
  categories: string[],
  to: AccountRef | null,
  priceUsd: string | null,
) {
  return {
    payment: {
      meta: { id, timestamp: at, comment: '', categories, flow_id: null, contact_id: null },
      store_id: 'bank',
      amount,
      to,
      price: { price_usd: priceUsd, price_base: null, price_base_currency: null, fx_override: null },
    },
  } as unknown as Transaction
}

describe('categorySpends', () => {
  it('weighs the payments of the category in USD and names the side they paid', () => {
    const txs = [
      payment('a', '2026-11-03T12:00:00', '100', ['cafe'], { raw: 'Кофемания' }, '0.01'),
      payment('b', '2026-11-04T12:00:00', '5', ['cafe'], null, null),
      payment('c', '2026-11-05T12:00:00', '50', ['taxi'], { raw: 'Такси' }, '0.01'),
    ]
    const spends = categorySpends(txs, 'cafe', (side) => ('raw' in side ? side.raw : ''))
    expect(spends).toEqual([
      { date: '2026-11-03', place: 'Кофемания', weight: 1 },
      { date: '2026-11-04', place: null, weight: 5 },
    ])
  })

  it('counts the subcategories of a parent', () => {
    const txs = [payment('a', '2026-11-03T12:00:00', '7', ['water'], null, null)]
    expect(categorySpends(txs, 'groceries', () => '', ['water'])).toHaveLength(1)
    expect(categorySpends(txs, 'groceries', () => '')).toHaveLength(0)
  })
})

describe('burnUp', () => {
  it('runs the total up to today and lands on the limit-currency total', () => {
    const days = burnUp([spend('2026-11-02', 'A', 1), spend('2026-11-03', 'B', 3)], '2026-11', 30, '2026-11-04', 800)
    expect(days.map((day) => day.spent)).toEqual([0, 200, 800, 800])
    expect(days.at(-1)?.date).toBe('2026-11-04')
  })

  it('finds the day the limit was passed', () => {
    const days = [
      { date: '2026-11-01', spent: 100 },
      { date: '2026-11-02', spent: 900 },
    ]
    expect(limitCrossed(days, 800)?.date).toBe('2026-11-02')
    expect(limitCrossed(days, 1000)).toBeNull()
    expect(limitCrossed(days, null)).toBeNull()
  })
})

describe('categoryPlaces', () => {
  it('groups by place, shares the total by weight, biggest first', () => {
    const places = categoryPlaces(
      [spend('d', 'A', 1), spend('d', 'B', 2), spend('d', 'A', 1), spend('d', null, 4)],
      800,
    )
    expect(places).toEqual([
      { label: 'A', count: 2, amount: 200, purchaseId: null },
      { label: 'B', count: 1, amount: 200, purchaseId: null },
    ])
  })
})

describe('card purchases of a category', () => {
  const bought = (id: string, shop: string | undefined, value: string | undefined) =>
    ({ event_id: id, day: '2026-11-12', shop, value, currency: 'rub' }) as unknown as CardPurchaseRow

  it('weigh by what the budget counts in USD; a refund is negative, one without a price is left out', () => {
    const rows = [
      bought('p', ' Invented Cafe ', '900'),
      bought('r', 'Invented Shop', '-450'),
      bought('u', 'X', undefined),
    ]
    expect(purchaseSpends(rows, (amount) => amount / 90)).toEqual([
      { date: '2026-11-12', place: 'Invented Cafe', weight: 10, purchaseId: 'p' },
      { date: '2026-11-12', place: 'Invented Shop', weight: -5, purchaseId: 'r' },
    ])
  })

  it('a place of purchases alone opens the last one, a place the journal has too stays a journal search', () => {
    const places = categoryPlaces(
      [
        { ...spend('d', 'A', 3), purchaseId: 'p2' },
        { ...spend('d', 'A', -1), purchaseId: 'p1' },
        { ...spend('d', 'B', 1), purchaseId: 'p3' },
        spend('d', 'B', 1),
        { ...spend('d', 'C', -1), purchaseId: 'p4' },
      ],
      30,
    )
    expect(places).toEqual([
      { label: 'A', count: 1, amount: 20, purchaseId: 'p2' },
      { label: 'B', count: 2, amount: 20, purchaseId: null },
    ])
  })

  it('a month a refund took under zero stays negative in figures and rests on zero in the chart', () => {
    const days = burnUp([spend('2026-11-02', 'A', -2)], '2026-11', 30, '2026-11-03', -160)
    expect(days.map((day) => day.spent)).toEqual([0, -160, -160])
    const chart = categoryGeometry([0, -160, -160], 30, 800, 318, 222)
    expect(chart.points.every((point) => point.y === chart.zero)).toBe(true)
    expect(
      categoryMonths(
        {
          meta: { months: ['2026-11'] },
          groups: [{ rows: [{ key: 'cafe', cells: ['-160'] }] }],
        } as unknown as CategoriesReport,
        'cafe',
      ),
    ).toEqual([{ key: '2026-11', spent: -160 }])
  })
})

describe('months', () => {
  const report = {
    meta: { months: ['2026-10', '2026-11'] },
    groups: [{ group: 'daily', rows: [{ key: 'cafe', cells: ['8000', '9800'] }] }],
  } as unknown as CategoriesReport

  it('reads the category row month by month, nothing for a missing one', () => {
    expect(categoryMonths(report, 'cafe')).toEqual([
      { key: '2026-10', spent: 8000 },
      { key: '2026-11', spent: 9800 },
    ])
    expect(categoryMonths(report, 'taxi').map((month) => month.spent)).toEqual([0, 0])
  })

  it('says the mean, the months over the limit and the change to the month before', () => {
    const months = categoryMonths(report, 'cafe')
    expect(monthsSummary(months, 8500)).toEqual({ average: 8900, over: 1 })
    expect(monthChange(months, 1)).toBe(23)
    expect(monthChange(months, 0)).toBeNull()
  })
})

describe('categoryGeometry', () => {
  it('steps the axis as the board does: 0 · 4 · 8 · 12 тыс for 9 800 over 8 000', () => {
    expect(burnStep(9800)).toBe(4000)
    const chart = categoryGeometry([0, 5000, 9800], 30, 8000, 318, 222)
    expect(chart.ticks.map((tick) => tick.value)).toEqual([12000, 8000, 4000, 0])
    expect(chart.limit).not.toBeNull()
    expect(chart.points).toHaveLength(3)
    expect(chart.even.startsWith('M56,')).toBe(true)
  })

  it('keeps the readout on a lived day', () => {
    expect(categoryDayAt(310, 30, 18, 318)).toBe(17)
    expect(categoryDayAt(0, 30, 18, 318)).toBe(0)
  })
})
