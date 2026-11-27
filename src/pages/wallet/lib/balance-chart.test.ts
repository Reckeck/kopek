import { describe, expect, it } from 'vitest'

import { balanceDayAt, balanceGeometry, dailyBalances, daysInRange, fillDays } from './balance-chart'

const point = (ts: string, value: string) => ({ ts, ts_ms: 0n, value_usd: value, value_base: value })

describe('dailyBalances', () => {
  it('keeps the last value of each day, oldest first', () => {
    const days = dailyBalances([
      point('2026-11-02T10:00:00Z', '5'),
      point('2026-11-01T09:00:00Z', '1'),
      point('2026-11-02T20:00:00Z', '7'),
    ])
    expect(days).toEqual([
      { date: '2026-11-01', value: 1 },
      { date: '2026-11-02', value: 7 },
    ])
  })
})

describe('daysInRange', () => {
  const days = [
    { date: '2026-08-01', value: 1 },
    { date: '2026-10-20', value: 2 },
    { date: '2026-11-18', value: 3 },
  ]
  it('keeps the last 30 days for a month', () => {
    expect(daysInRange(days, 'month', '2026-11-18').map((day) => day.date)).toEqual(['2026-10-20', '2026-11-18'])
  })
  it('keeps everything for all', () => {
    expect(daysInRange(days, 'all', '2026-11-18')).toHaveLength(3)
  })
})

describe('balanceGeometry', () => {
  it('is empty without days', () => {
    expect(balanceGeometry([])).toBeNull()
  })
  it('steps the axis by round numbers down to zero', () => {
    const geometry = balanceGeometry([
      { date: '2026-11-01', value: 100000 },
      { date: '2026-11-02', value: 130000 },
      { date: '2026-11-03', value: 52000 },
    ])
    expect(geometry?.ticks.map((tick) => tick.value)).toEqual([150000, 100000, 50000, 0])
    expect(geometry?.dates.map((date) => date.index)).toEqual([0, 1, 2])
    expect(geometry?.zero).toBe(geometry?.ticks.at(-1)?.y)
  })
})

describe('balanceDayAt', () => {
  it('maps a pointer to the nearest day, clamped', () => {
    expect(balanceDayAt(0, 31, 650)).toBe(0)
    expect(balanceDayAt(640, 31, 650)).toBe(30)
  })
})

describe('fillDays', () => {
  it('carries the last balance over the quiet days and ends on the current sum', () => {
    const days = fillDays(
      [
        { date: '2026-11-01', value: 10 },
        { date: '2026-11-03', value: 30 },
      ],
      '2026-11-05',
      50,
    )
    expect(days.map((day) => day.value)).toEqual([10, 10, 30, 30, 50])
  })
  it('is today alone without a history', () => {
    expect(fillDays([], '2026-11-05', 7)).toEqual([{ date: '2026-11-05', value: 7 }])
  })
})
