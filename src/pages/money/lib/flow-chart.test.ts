import { describe, expect, it } from 'vitest'

import { FLOW_CHART, flowChartGeometry, shownMonths } from './flow-chart'
import type { FlowMonth } from './report-flow'

const month = (key: string, over: Partial<FlowMonth> = {}): FlowMonth => ({
  month: key,
  income: 100,
  fixed: 30,
  flexible: 20,
  spent: 50,
  aside: 0,
  net: 50,
  partial: false,
  forecast: null,
  ...over,
})
const year = Array.from({ length: 12 }, (_unused, index) => month(`2026-${String(index + 1).padStart(2, '0')}`))

describe('flowChartGeometry', () => {
  it('stacks flexible on mandatory beside the income, all standing on zero', () => {
    const { bands, zero } = flowChartGeometry([month('2026-10')], 600, null)
    const [band] = bands
    expect(band.income.y + band.income.height).toBeCloseTo(zero)
    expect(band.fixed.y + band.fixed.height).toBeCloseTo(zero)
    expect(band.flexible.y + band.flexible.height).toBeCloseTo(band.fixed.y)
    expect(band.flexible.x).toBe(band.fixed.x)
    expect(band.income.x + band.income.width).toBeLessThan(band.fixed.x)
    expect(band.income.height).toBeCloseTo(band.fixed.height + band.flexible.height + band.flexible.height * 2.5)
  })

  it('draws the spending still ahead of a running month as an outline above its bar', () => {
    const { bands } = flowChartGeometry([month('2026-12', { partial: true, forecast: 80 })], 600, null)
    const ahead = bands[0].ahead
    expect(ahead).not.toBeNull()
    expect((ahead?.y ?? 0) + (ahead?.height ?? 0)).toBeCloseTo(bands[0].flexible.y)
    expect(flowChartGeometry([month('2026-12', { partial: true, forecast: 40 })], 600, null).bands[0].ahead).toBeNull()
  })

  it('puts the usual spending on the money axis and keeps the rows under the plot', () => {
    const geometry = flowChartGeometry([month('2026-10')], 600, 50)
    expect(geometry.usualY).toBeCloseTo(geometry.bands[0].flexible.y)
    expect(flowChartGeometry([month('2026-10')], 600, null).usualY).toBeNull()
    expect(geometry.labelY).toBeGreaterThan(geometry.zero)
    expect(geometry.netY).toBeGreaterThan(geometry.labelY)
    expect(geometry.netY).toBeLessThan(FLOW_CHART.height)
  })

  it('starts the money axis at zero even when a month ends short', () => {
    const geometry = flowChartGeometry([month('2026-10', { net: -500 })], 600, null)
    expect(Math.min(...geometry.ticks.map((tick) => tick.value))).toBe(0)
  })
})

describe('shownMonths', () => {
  it('keeps the last six months on a narrow chart and all of them on a wide one', () => {
    expect(shownMonths(year, 340).map((entry) => entry.month)).toEqual(year.slice(6).map((entry) => entry.month))
    expect(shownMonths(year, 900)).toHaveLength(12)
  })
})
