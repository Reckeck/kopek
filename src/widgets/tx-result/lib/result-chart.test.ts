import { describe, expect, it } from 'vitest'

import { RESULT_CHART, niceStep, resultChartGeometry } from './result-chart'

describe('niceStep', () => {
  it('rounds a third of the top to 1, 2 or 5 of its power', () => {
    expect(niceStep(5200)).toBe(2000)
    expect(niceStep(900)).toBe(500)
    expect(niceStep(30)).toBe(10)
  })
})

describe('resultChartGeometry', () => {
  it('puts zero over the month labels and the highest tick over the tallest bar', () => {
    const chart = resultChartGeometry([2900, 5200, 0], 318, 190, 3490)
    const zero = 190 - RESULT_CHART.bottom
    expect(chart.ticks.map((tick) => tick.value)).toEqual([0, 2000, 4000, 6000])
    expect(chart.ticks[0].y).toBe(zero)
    expect(chart.ticks[3].y).toBe(RESULT_CHART.top)
    expect(chart.bars[1].y).toBeGreaterThan(RESULT_CHART.top)
    expect(chart.bars[2].height).toBe(0)
    expect(chart.average).toBeCloseTo(zero - (3490 / 6000) * (zero - RESULT_CHART.top))
  })

  it('spreads the bars evenly between the label column and the right edge', () => {
    const chart = resultChartGeometry([1, 1], 256, 190, 0)
    expect(chart.bars[0].center).toBe(RESULT_CHART.left + 49.5)
    expect(chart.bars[1].center).toBe(RESULT_CHART.left + 148.5)
    expect(chart.average).toBeNull()
  })

  it('draws no bar for a month under zero', () => {
    const chart = resultChartGeometry([-50, 100], 318, 190, 0)
    expect(chart.bars[0].height).toBe(0)
    expect(chart.bars[1].height).toBeGreaterThan(0)
  })
})
