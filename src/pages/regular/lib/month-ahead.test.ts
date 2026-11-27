import { describe, expect, it } from 'vitest'

import { monthAhead, plannedFrom, sumsByDay } from './month-ahead'

const item = (date: string, amount: string | null, kind: UpcomingKind = 'automation'): UpcomingItem => ({
  kind,
  source_id: date,
  at: `${date}T09:00:00Z`,
  date,
  title: date,
  store_id: null,
  amount,
  asset: null,
  shortfall: null,
  estimated: false,
})

describe('month ahead', () => {
  const items = [
    item('2026-11-30', '-45000'),
    item('2026-11-20', '30000'),
    item('2026-11-22', '-900'),
    item('2026-11-05', '150000'),
    item('2026-11-25', '-15000'),
    item('2026-11-21', null, 'reminder'),
    item('2026-11-24', '-100', 'rejected_run'),
  ]

  it('sums what still goes out and comes in from today, leaving out reminders and runs', () => {
    expect(monthAhead(items, '2026-11-18')).toEqual({ out: -60900, in: 30000, payments: 3, incomes: 1 })
  })

  it('orders the planned items by date', () => {
    expect(plannedFrom(items, '2026-11-18').map((entry) => entry.date)).toEqual([
      '2026-11-20',
      '2026-11-22',
      '2026-11-25',
      '2026-11-30',
    ])
  })

  it('adds up a day', () => {
    const sums = sumsByDay([...items, item('2026-11-22', '-100')])
    expect(sums.get('2026-11-22')).toBe(-1000)
    expect(sums.has('2026-11-21')).toBe(false)
  })
})
