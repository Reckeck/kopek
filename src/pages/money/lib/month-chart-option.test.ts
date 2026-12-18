import { describe, expect, it } from 'vitest'

import type { ChartColors } from '@/shared/lib/chart-theme'

import type { MonthChartModel } from './month-chart'
import { monthChartOption } from './month-chart-option'

const colors = new Proxy({}, { get: (_target, key) => String(key) }) as ChartColors
const labels = { spent: 'spent', forecast: 'forecast', usual: 'usual', pool: 'pool' }
type Series = { name: string; type: string; data: unknown[]; stack?: string; lineStyle?: { type?: string } }
const seriesOf = (model: MonthChartModel) =>
  (monthChartOption(colors, { model, currency: 'RUB', labels }) as unknown as { series: Series[] }).series

const running: MonthChartModel = {
  days: [1, 2, 3, 4],
  spent: [100, 200, null, null],
  forecast: [null, 200, 300, 400],
  usual: [50, 100, 150, 200],
  band: { low: [30, 60, 90, 120], high: [70, 140, null, 280] },
  pool: 1000,
  today: 2,
  figures: { spent: 200, vsUsual: 100, toEnd: 600 },
}

describe('month chart option', () => {
  it('draws the band, the usual line, the pool, the dashed forecast, the spent line and today', () => {
    const series = seriesOf(running)
    expect(series.map((entry) => entry.name)).toEqual([
      'band-low',
      'band-high',
      'usual',
      'pool',
      'forecast',
      'spent',
      'spent',
    ])
    expect(series[4].lineStyle?.type).toBe('dashed')
    expect(series[6]).toMatchObject({ type: 'scatter', data: [['2', 200]] })
  })

  it('stacks the band as its height above the low edge, a gap where an edge is missing', () => {
    const [low, high] = seriesOf(running)
    expect(low.stack).toBe(high.stack)
    expect(high.data).toEqual([40, 80, null, 160])
  })

  it('draws the pool as a flat level over the month', () => {
    expect(seriesOf(running)[3].data).toEqual([1000, 1000, 1000, 1000])
  })

  it('leaves out what a closed month without a baseline or income does not have', () => {
    const closed: MonthChartModel = {
      ...running,
      spent: [100, 200, 300, 400],
      forecast: [null, null, null, null],
      usual: [null, null, null, null],
      band: null,
      pool: null,
      today: null,
    }
    expect(seriesOf(closed).map((entry) => entry.name)).toEqual(['spent'])
  })
})
