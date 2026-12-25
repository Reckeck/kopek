import { describe, expect, it } from 'vitest'

import { addDays, dayBars, hasBars } from './upcoming-days'
import type { FeedDay } from './upcoming-feed'

const RUB: AssetRef = { symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }
const USD: AssetRef = { ...RUB, symbol: 'USD', name: 'USD', quote: 'USD' }

function item(id: string, date: string, amount: string, asset: AssetRef = RUB): UpcomingItem {
  return {
    kind: 'automation',
    source_id: id,
    at: `${date}T09:00:00Z`,
    date,
    title: id,
    store_id: null,
    amount,
    asset,
    shortfall: null,
    estimated: false,
  }
}

const day = (date: string, ...items: UpcomingItem[]): FeedDay => ({
  date,
  entries: items.map((each) => ({ kind: 'item' as const, item: each })),
})
const rate = (flow: { amount: number; currency: string }) => (flow.currency === 'USD' ? flow.amount * 100 : flow.amount)

describe('addDays', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01')
  })
})

describe('dayBars', () => {
  it('has one slot per day from today, empty where the feed has nothing', () => {
    const bars = dayBars([], '2026-12-26', rate, 5)
    expect(bars.map((bar) => bar.date)).toEqual(['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30'])
    expect(hasBars(bars)).toBe(false)
  })

  it('splits a day into income and spend in the base currency', () => {
    const feed = [
      day(
        '2026-12-27',
        item('a', '2026-12-27', '-300'),
        item('b', '2026-12-27', '1000'),
        item('c', '2026-12-27', '-2', USD),
      ),
    ]
    const bars = dayBars(feed, '2026-12-26', rate, 3)
    expect(bars[1]).toEqual({ date: '2026-12-27', income: 1000, spend: 500 })
    expect(bars[0]).toEqual({ date: '2026-12-26', income: 0, spend: 0 })
    expect(hasBars(bars)).toBe(true)
  })

  it('leaves a flow without a rate out and ignores days past the span', () => {
    const feed = [
      day('2026-12-26', item('a', '2026-12-26', '-5', USD)),
      day('2027-02-01', item('b', '2027-02-01', '10')),
    ]
    const bars = dayBars(feed, '2026-12-26', (flow) => (flow.currency === 'USD' ? null : flow.amount), 2)
    expect(bars).toEqual([
      { date: '2026-12-26', income: 0, spend: 0 },
      { date: '2026-12-27', income: 0, spend: 0 },
    ])
  })
})
