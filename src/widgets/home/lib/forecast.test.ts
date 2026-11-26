import { describe, expect, it } from 'vitest'

import { addDays, buildForecast } from './forecast'

const item = (date: string, amount: string | null, title = 'x') => ({ date, amount, title })

describe('buildForecast', () => {
  it('steps the balance on each planned day and finds the lowest one', () => {
    const forecast = buildForecast(
      50_000,
      [item('2026-11-22', '-900'), item('2026-11-25', '-45000'), item('2026-12-05', '60000', 'Зарплата')],
      '2026-11-20',
    )
    expect(forecast.points).toHaveLength(31)
    expect(forecast.points[0]).toEqual({ date: '2026-11-20', balance: 50_000 })
    expect(forecast.min).toEqual({ date: '2026-11-25', balance: 4_100 })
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

  it('adds days across a month end', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
  })
})
