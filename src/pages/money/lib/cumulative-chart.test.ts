import { describe, expect, it } from 'vitest'

import type { ChartColors } from '@/shared/lib/chart-theme'

import { cumulativeDrawn, cumulativeNow, cumulativeOption, dayTicks } from './cumulative-chart'

const colors = new Proxy({}, { get: (_target, key) => String(key) }) as ChartColors
const days = (lived: number, usual: boolean, total = 30): CumDay[] =>
  Array.from({ length: total }, (_unused, index) => ({
    day: index + 1,
    spent: index < lived ? String((index + 1) * 100) : null,
    usual: usual ? String((index + 1) * 150) : null,
    usual_low: null,
    usual_high: null,
  }))
const labels = { actual: 'this', usual: 'usual', limit: 'limit' }
const names = (option: unknown) => (option as { series: { name: string; type: string }[] }).series

describe('cumulative chart', () => {
  it('reads the last lived day against the usual month', () => {
    expect(cumulativeNow(days(6, true))).toEqual({ day: 6, spent: 600, usual: 900, delta: -300 })
    expect(cumulativeNow(days(6, false))).toEqual({ day: 6, spent: 600, usual: null, delta: null })
    expect(cumulativeNow(days(0, true))).toBeNull()
  })

  it('draws only from three lived days', () => {
    expect(cumulativeDrawn(days(2, true))).toBe(false)
    expect(cumulativeDrawn(days(3, true))).toBe(true)
  })

  it('ticks the 1st, the weeks and the last day', () => {
    expect(dayTicks(31)).toEqual([1, 8, 15, 22, 31])
    expect(dayTicks(30)).toEqual([1, 8, 15, 22, 30])
    expect(dayTicks(28)).toEqual([1, 8, 15, 22, 28])
  })

  it('leaves the days ahead undrawn and marks today', () => {
    const option = cumulativeOption(colors, { days: days(6, true), limit: 5000, currency: 'RUB', today: true, labels })
    const series = (option as { series: { data: unknown[]; type: string }[] }).series
    expect(series[0].data.slice(5, 8)).toEqual([600, null, null])
    expect(names(option).map((entry) => entry.type)).toEqual(['line', 'line', 'line', 'scatter'])
    expect(series[3].data).toEqual([['6', 600]])
    expect((option as { yAxis: { min: number } }).yAxis.min).toBe(0)
  })

  it('has no usual line without a baseline and no limit line without a limit', () => {
    const option = cumulativeOption(colors, {
      days: days(30, false),
      limit: null,
      currency: 'RUB',
      today: false,
      labels,
    })
    expect(names(option).map((entry) => entry.name)).toEqual(['this'])
  })
})
