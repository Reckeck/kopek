import { describe, expect, it } from 'vitest'

import { niceStep, PACE_CHART, paceDateTicks, paceDayAt, paceGeometry } from './pace-chart'

const month = (lived: number, length = 30, budget = 90_000) =>
  Array.from({ length }, (_unused, index) => ({
    date: `2026-11-${String(index + 1).padStart(2, '0')}`,
    left: budget - (budget / length) * (index + 1),
    forecast: index >= lived,
  }))

describe('niceStep', () => {
  it('splits a span into about three round steps', () => {
    expect(niceStep(90_000)).toBe(30_000)
    expect(niceStep(150_000)).toBe(50_000)
    expect(niceStep(3_000)).toBe(1_000)
  })
})

describe('paceDateTicks', () => {
  it('names the 1st, each week and the last day, dropping a week too close to the end', () => {
    expect(paceDateTicks(30)).toEqual([
      { index: 0, last: false },
      { index: 7, last: false },
      { index: 14, last: false },
      { index: 21, last: false },
      { index: 29, last: true },
    ])
  })
})

describe('paceGeometry', () => {
  it('scales from the pool to zero and splits the lived line from the forecast at today', () => {
    const geometry = paceGeometry(month(18), 90_000)
    expect(geometry.ticks.map((tick) => tick.value)).toEqual([90_000, 60_000, 30_000, 0])
    expect(geometry.ticks[0].y).toBe(PACE_CHART.top)
    expect(geometry.zero).toBe(PACE_CHART.height - PACE_CHART.bottom)
    expect(geometry.today).toBe(17)
    expect(geometry.actual.split('L')).toHaveLength(18)
    expect(geometry.forecast.split('L')).toHaveLength(13)
    expect(geometry.plan).toBe(
      `M${PACE_CHART.left},${PACE_CHART.top}L${PACE_CHART.width - PACE_CHART.right},${geometry.zero}`,
    )
  })

  it('has no forecast once the month is lived through', () => {
    const geometry = paceGeometry(month(30), 90_000)
    expect(geometry.today).toBe(29)
    expect(geometry.forecast).toBe('')
  })
})

describe('paceDayAt', () => {
  it('finds the day under the pointer and clamps outside the plot', () => {
    expect(paceDayAt(PACE_CHART.left, 30)).toBe(0)
    expect(paceDayAt(PACE_CHART.width, 30)).toBe(29)
    expect(paceDayAt(0, 30)).toBe(0)
  })
})
