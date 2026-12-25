import { describe, expect, it } from 'vitest'

import { txEntry } from '../../lib/list-entry'
import { groupByDay, groupByMonth, groupEntriesByDay } from './group-by-day'

const asset = { symbol: 'USD', kind: 'fiat' }
const meta = (id: string, timestamp: string) => ({
  id,
  timestamp,
  comment: '',
  categories: [],
  flow_id: null,
  contact_id: null,
  origin: 'manual',
})
const payment = (id: string, timestamp: string, amount: string, priceUsd: string | null) =>
  ({
    payment: {
      meta: meta(id, timestamp),
      store_id: 'cash',
      to: null,
      asset,
      amount,
      fee: null,
      price: priceUsd ? { price_usd: priceUsd } : null,
    },
  }) as unknown as Transaction
const transfer = (id: string, timestamp: string, from: string, to: string) =>
  ({
    transfer: {
      meta: meta(id, timestamp),
      from: { store: from },
      to: { store: to },
      asset,
      amount: '50',
      fee: null,
      price: { price_usd: '1' },
    },
  }) as unknown as Transaction

const rootOf = (id: string) => id.split('/')[0]
const noon = (day: string) => new Date(`${day}T12:00:00`).toISOString()

describe('groupByDay', () => {
  it('groups consecutive transactions by local day and keeps the order they come in', () => {
    const days = groupByDay(
      [
        payment('a', noon('2026-11-26'), '10', '1'),
        payment('b', noon('2026-11-26'), '5', '1'),
        payment('c', noon('2026-11-25'), '7', '1'),
        payment('d', noon('2026-11-26'), '1', '1'),
      ],
      1,
      rootOf,
    )
    expect(days.map((day) => day.date)).toEqual(['2026-11-26', '2026-11-25', '2026-11-26'])
    expect(days[0].txs.map((tx) => Object.values(tx)[0].meta.id)).toEqual(['a', 'b'])
  })

  it('totals what came in minus what went out, at the price times the rate', () => {
    const [day] = groupByDay([payment('a', noon('2026-11-26'), '10', '2')], 3, rootOf)
    expect(day.totalBase).toBe(-60)
    expect(day.partial).toBe(false)
  })

  it('leaves a move between own wallets of one root out of the total', () => {
    const [day] = groupByDay(
      [transfer('t', noon('2026-11-26'), 'bank/card', 'bank/savings'), payment('a', noon('2026-11-26'), '10', '1')],
      1,
      rootOf,
    )
    expect(day.txs).toHaveLength(2)
    expect(day.totalBase).toBe(-10)
  })

  it('marks the day partial when a leg has no price and counts that transaction not at all', () => {
    const [day] = groupByDay(
      [payment('a', noon('2026-11-26'), '10', null), payment('b', noon('2026-11-26'), '4', '1')],
      1,
      rootOf,
    )
    expect(day.partial).toBe(true)
    expect(day.totalBase).toBe(-4)
  })
})

describe('groupByMonth', () => {
  it('folds the days of one month into one group with their totals', () => {
    const months = groupByMonth(
      groupByDay(
        [
          payment('a', noon('2026-11-26'), '10', '1'),
          payment('b', noon('2026-11-03'), '5', null),
          payment('c', noon('2026-10-31'), '7', '1'),
        ],
        1,
        rootOf,
      ),
    )
    expect(months.map((month) => [month.date, month.txs.length, month.totalBase, month.partial])).toEqual([
      ['2026-11', 2, -10, true],
      ['2026-10', 1, -7, false],
    ])
  })
})

describe('groupEntriesByDay', () => {
  it('counts a card purchase in its day by the core’s base value, a refund back, one without a value apart', () => {
    const purchase = (id: string, time: string, value_base?: string) => ({
      kind: 'purchase' as const,
      id,
      time: Date.parse(time),
      purchase: { event_id: id, time, value_base } as unknown as CardPurchaseRow,
    })
    const [day, before] = groupEntriesByDay(
      [
        purchase('p', noon('2026-11-26'), '30'),
        txEntry(payment('a', noon('2026-11-26'), '10', '2')),
        purchase('r', noon('2026-11-25'), '-5'),
        purchase('u', noon('2026-11-25')),
      ],
      1,
      rootOf,
    )
    expect([day.entries.length, day.txs.length, day.totalBase, day.partial]).toEqual([2, 1, -50, false])
    expect([before.entries.length, before.txs.length, before.totalBase, before.partial]).toEqual([2, 0, 5, true])
  })
})

describe('per-currency sums', () => {
  const inCurrency = (id: string, timestamp: string, amount: string, symbol: string) => {
    const tx = payment(id, timestamp, amount, '1')
    const leg = (tx as unknown as { payment: { asset: { symbol: string } } }).payment
    leg.asset = { ...leg.asset, symbol }
    return tx
  }
  const sorted = (sums: { currency: string; amount: number }[]) =>
    [...sums].sort((left, right) => left.currency.localeCompare(right.currency))

  it('keeps one net per currency on a multi-currency day and leaves own moves out', () => {
    const [day] = groupByDay(
      [
        inCurrency('a', noon('2026-11-26'), '2650', 'RUB'),
        inCurrency('b', noon('2026-11-26'), '-100', 'USD'),
        inCurrency('c', noon('2026-11-26'), '-480', 'USDT'),
        inCurrency('d', noon('2026-11-26'), '50', 'RUB'),
        transfer('t', noon('2026-11-26'), 'cash/a', 'cash/b'),
      ],
      1,
      rootOf,
    )
    expect(sorted(day.currencies)).toEqual([
      { currency: 'rub', amount: -2700 },
      { currency: 'usd', amount: 100 },
      { currency: 'usdt', amount: 480 },
    ])
  })

  it('folds the days of a month into one list of currencies', () => {
    const [month] = groupByMonth(
      groupByDay(
        [
          inCurrency('a', noon('2026-11-26'), '-10', 'USD'),
          inCurrency('b', noon('2026-11-25'), '-5', 'USD'),
          inCurrency('c', noon('2026-11-25'), '300', 'RUB'),
        ],
        1,
        rootOf,
      ),
    )
    expect(sorted(month.currencies)).toEqual([
      { currency: 'rub', amount: -300 },
      { currency: 'usd', amount: 15 },
    ])
  })
})
