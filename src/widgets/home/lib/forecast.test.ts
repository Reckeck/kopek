import { describe, expect, it } from 'vitest'

import { addDays, belowFloor, buildForecast } from './forecast'

const item = (date: string, amount: string | null, title = 'x') => ({ date, amount, title })

describe('buildForecast', () => {
  it('steps the balance on each planned day and finds the lowest one', () => {
    const forecast = buildForecast(
      50_000,
      [item('2026-11-22', '-900'), item('2026-11-25', '-45000'), item('2026-12-05', '60000', 'Зарплата')],
      '2026-11-20',
    )
    expect(forecast.points).toHaveLength(31)
    expect(forecast.points[0]).toEqual({ date: '2026-11-20', balance: 50_000, spread: 0 })
    expect(forecast.min).toMatchObject({ date: '2026-11-25', balance: 4_100 })
    expect(forecast.recovery?.title).toBe('Зарплата')
    expect(forecast.events.map((event) => event.index)).toEqual([1, 2, 3])
  })

  it('ignores items without an amount and outside the span', () => {
    const forecast = buildForecast(
      100,
      [item('2026-11-21', null), item('2027-01-30', '-50'), item('2026-11-19', '-5')],
      '2026-11-20',
    )
    expect(forecast.events).toEqual([])
    expect(forecast.min.balance).toBe(100)
    expect(forecast.recovery).toBeNull()
  })

  it('spends perDay every day after today and widens the band with the days', () => {
    const forecast = buildForecast(1_000, [], '2026-11-20', 10, 50)
    expect(forecast.points[0]).toMatchObject({ balance: 1_000, spread: 0 })
    expect(forecast.points[10].balance).toBe(500)
    expect(forecast.points[10].spread).toBeCloseTo(150)
    expect(forecast.min.date).toBe('2026-11-30')
  })

  it('adds days across a month end', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
  })
})

describe('belowFloor', () => {
  const forecast = buildForecast(30_000, [item('2026-12-01', '-25000'), item('2026-12-05', '120000')], '2026-11-27')

  it('gives the first run of days under the threshold', () => {
    expect(belowFloor(forecast, 20_000)).toEqual({ start: '2026-12-01', end: '2026-12-04' })
  })

  it('is null without a threshold or when the line stays over it', () => {
    expect(belowFloor(forecast, null)).toBeNull()
    expect(belowFloor(forecast, 1_000)).toBeNull()
  })
})
