import type { ChartColors } from '@/shared/lib/chart-theme'
import { axisMoney } from '@/shared/lib/chart-theme'
import type { ChartOption } from '@/shared/lib/echarts'
import { kitCategoryAxis, kitGrid, kitTooltip, kitValueAxis } from '@/shared/lib/echarts-kit'

import { dayTicks } from './cumulative-chart'
import type { MonthChartModel } from './month-chart'

export interface MonthChartLabels {
  spent: string
  forecast: string
  usual: string
  pool: string
}

export interface MonthChartOptionInput {
  model: MonthChartModel
  currency: string
  labels: MonthChartLabels
}

const BAND_STACK = 'usual-band'
const line = { type: 'line' as const, showSymbol: false, connectNulls: false }

/** The band as a stack: an invisible low edge, then the height above it filled with the band colour. */
function bandSeries(colors: ChartColors, band: NonNullable<MonthChartModel['band']>): unknown[] {
  const height = band.low.map((low, index) => {
    const high = band.high[index]
    return low === null || high === null || high === undefined ? null : high - low
  })
  const edge = { ...line, silent: true, stack: BAND_STACK, tooltip: { show: false }, lineStyle: { opacity: 0 }, z: 1 }
  return [
    { ...edge, name: 'band-low', data: band.low },
    { ...edge, name: 'band-high', data: height, areaStyle: { color: colors.band, opacity: 0.6 } },
  ]
}

/** The level «available for flexible»: a flat dashed line across the month. */
function poolSeries(colors: ChartColors, input: MonthChartOptionInput, pool: number) {
  return {
    ...line,
    name: input.labels.pool,
    silent: true,
    data: input.model.days.map(() => pool),
    lineStyle: { color: colors.over, width: 1, type: 'dashed' as const },
    itemStyle: { color: colors.over },
    z: 2,
  }
}

/**
 * M2: the non-mandatory spending by day, cumulative — the usual month's median inside its band, the level available,
 * this month solid up to today with a dot on today, then the dashed pace to the month's end. The money axis starts at
 * zero.
 */
export function monthChartOption(colors: ChartColors, input: MonthChartOptionInput): ChartOption {
  const { model, labels } = input
  const ticks = new Set(dayTicks(model.days.length))
  const series: unknown[] = []
  if (model.band) series.push(...bandSeries(colors, model.band))
  if (model.usual.some((value) => value !== null)) {
    series.push({
      ...line,
      name: labels.usual,
      data: model.usual,
      lineStyle: { color: colors.reference, width: 1.5 },
      itemStyle: { color: colors.reference },
      z: 2,
    })
  }
  if (model.pool !== null) series.push(poolSeries(colors, input, model.pool))
  if (model.forecast.some((value) => value !== null)) {
    series.push({
      ...line,
      name: labels.forecast,
      data: model.forecast,
      lineStyle: { color: colors.actual, width: 1.5, type: 'dashed' as const },
      itemStyle: { color: colors.actual },
      z: 3,
    })
  }
  series.push({
    ...line,
    name: labels.spent,
    data: model.spent,
    lineStyle: { color: colors.actual, width: 2.5 },
    itemStyle: { color: colors.actual },
    z: 4,
  })
  const todaySpent = model.today === null ? null : (model.spent[model.today - 1] ?? null)
  if (model.today !== null && todaySpent !== null) {
    series.push({
      type: 'scatter' as const,
      name: labels.spent,
      silent: true,
      tooltip: { show: false },
      symbolSize: 9,
      data: [[String(model.today), todaySpent]],
      itemStyle: { color: colors.popover, borderColor: colors.actual, borderWidth: 2 },
      z: 5,
    })
  }
  return {
    animation: false,
    grid: { ...kitGrid(), top: 10 },
    xAxis: {
      ...kitCategoryAxis(colors, model.days.map(String)),
      axisLabel: { interval: (index: number) => ticks.has(index + 1) || index + 1 === model.today },
    },
    yAxis: {
      ...kitValueAxis(colors),
      scale: false,
      min: 0,
      splitNumber: 3,
      axisLabel: { formatter: (value: number) => axisMoney(value, input.currency) },
    },
    tooltip: { ...kitTooltip(colors), valueFormatter: (value: unknown) => axisMoney(Number(value), input.currency) },
    series,
  } as ChartOption
}
