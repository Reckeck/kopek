import { describe, expect, it } from 'vitest'

import { buildForecast } from './forecast'
import { CHART, dayAt, forecastGeometry } from './forecast-chart'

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
    expect(geometry.dates).toHaveLength(5)
  })
  it('finds the day under the pointer and clamps outside the plot', () => {
    expect(dayAt(CHART.left, 31)).toBe(0)
    expect(dayAt(CHART.width - CHART.right, 31)).toBe(30)
    expect(dayAt(-50, 31)).toBe(0)
    expect(dayAt(CHART.width + 50, 31)).toBe(30)
  })
})
