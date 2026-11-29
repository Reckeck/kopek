import { describe, expect, it } from 'vitest'

import { buildForecast } from './forecast'
import { CHART, dateTicks, dayAt, forecastGeometry } from './forecast-chart'

describe('forecastGeometry', () => {
  it('scales the line between round ticks and pins the low point and the markers', () => {
    const forecast = buildForecast(
      120_000,
      [
        { date: '2026-11-25', amount: '-100000', title: 'Аренда' },
        { date: '2026-12-05', amount: '60000', title: 'Зарплата' },
      ],
      '2026-11-20',
    )
    const geometry = forecastGeometry(forecast)
    expect(geometry.ticks.map((tick) => tick.value)).toEqual([150_000, 100_000, 50_000, 0])
    expect(geometry.ticks[0].y).toBe(CHART.top)
    expect(geometry.markers.map((marker) => marker.index)).toEqual([1, 2])
    expect(geometry.low.x).toBe(geometry.markers[0].x)
    expect(geometry.path.startsWith(`M${CHART.left},`)).toBe(true)
    expect(geometry.dates[0]).toMatchObject({ date: '2026-11-20', month: true })
  })

  it('draws the threshold only when it fits the scale', () => {
    const forecast = buildForecast(60_000, [], '2026-11-20')
    expect(forecastGeometry(forecast, CHART.width, 20_000).floor).toBeGreaterThan(CHART.top)
    expect(forecastGeometry(forecast, CHART.width, 900_000).floor).toBeNull()
  })
  it('finds the day under the pointer and clamps outside the plot', () => {
    expect(dayAt(CHART.left, 31)).toBe(0)
    expect(dayAt(CHART.width - CHART.right, 31)).toBe(30)
    expect(dayAt(-50, 31)).toBe(0)
    expect(dayAt(CHART.width + 50, 31)).toBe(30)
  })
})

describe('dateTicks', () => {
  it('names the ends and the 1st of a month, weekly ticks between (board «18 ноя · 25 · 1 дек · 8 · 18 дек»)', () => {
    const dates = Array.from({ length: 31 }, (_unused, day) => {
      const at = new Date(Date.UTC(2026, 10, 18 + day))
      return at.toISOString().slice(0, 10)
    })
    const ticks = dateTicks(dates).map((tick) => [dates[tick.index].slice(5), tick.month])
    expect(ticks).toEqual([
      ['11-18', true],
      ['11-25', false],
      ['12-01', true],
      ['12-08', false],
      ['12-18', true],
    ])
  })
})
