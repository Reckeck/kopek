import { describe, expect, it } from 'vitest'

import { paceVsUsual, plannedOut, poolUsed, spendingRows, weeklySpend, weeksGone } from './no-limits'

describe('no-limits budget', () => {
  it('spreads the month so far to a week', () => {
    expect(weeklySpend(70_000, 28)).toBe(17_500)
    expect(weeklySpend(0, 10)).toBeNull()
    expect(weeklySpend(700, 0)).toBe(4900)
  })

  it('counts at least one week gone', () => {
    expect(weeksGone(2)).toBe(1)
    expect(weeksGone(29)).toBe(4)
  })

  it('sums only the outgoing regular payments still ahead', () => {
    const items = [
      { kind: 'automation', amount: '-1000', date: '2026-11-20' },
      { kind: 'automation', amount: '-500', date: '2026-11-10' },
      { kind: 'loan_payment', amount: '-300', date: '2026-11-25' },
      { kind: 'automation', amount: '2000', date: '2026-11-25' },
      { kind: 'reminder', amount: '-50', date: '2026-11-25' },
      { kind: 'housing', amount: null, date: '2026-11-25' },
    ] as Pick<UpcomingItem, 'kind' | 'amount' | 'date'>[]
    expect(plannedOut(items, '2026-11-15')).toBe(-1300)
  })

  it('measures the pool already spent', () => {
    expect(poolUsed(1000, 250)).toBe(75)
    expect(poolUsed(1000, -100)).toBe(100)
    expect(poolUsed(null, 100)).toBe(0)
    expect(poolUsed(1000, null)).toBe(0)
  })

  it('gives each category its share and its bar against the biggest', () => {
    expect(
      spendingRows([
        { key: 'food', amount: 300 },
        { key: 'cafe', amount: 100 },
      ]),
    ).toEqual([
      { key: 'food', amount: 300, share: 75, bar: 100 },
      { key: 'cafe', amount: 100, share: 25, bar: (100 / 300) * 100 },
    ])
    expect(spendingRows([])).toEqual([])
  })

  it('compares the month with the previous one to the same date only when there is one', () => {
    const prev = (value: string, base: string | null) => ({ value, base, base_kind: 'prev_period' as const })
    expect(paceVsUsual(prev('120', '100'))).toBe('more')
    expect(paceVsUsual(prev('105', '100'))).toBe('usual')
    expect(paceVsUsual(prev('80', '100'))).toBe('less')
    expect(paceVsUsual(prev('80', '0'))).toBeNull()
    expect(paceVsUsual(prev('80', null))).toBeNull()
    expect(paceVsUsual({ value: '80', base: '100', base_kind: 'plan' })).toBeNull()
    expect(paceVsUsual(null)).toBeNull()
  })
})
