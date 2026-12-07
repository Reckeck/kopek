import { axisScale, axisShare } from '@/shared/lib/chart-scale'

import type { FlowMonth } from './report-flow'

/** Sizes of the «Поток» chart: the plot, the row of month names and the row of what stayed under it. */
export const FLOW_CHART = { height: 252, left: 50, right: 6, top: 10, labels: 22, net: 34, maxBar: 20 } as const
/** A narrow chart shows this many last months; the table under it has them all. */
export const NARROW_MONTHS = 6
export const NARROW_WIDTH = 480

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface FlowBand {
  month: string
  center: number
  /** The whole column: the pointer target. */
  hit: Rect
  income: Rect
  fixed: Rect
  flexible: Rect
  /** The running month's spending still ahead, as an outline on top of the bar. */
  ahead: Rect | null
  partial: boolean
  net: number
}

export interface FlowChartGeometry {
  width: number
  /** The y of the money axis' zero: the bars stand on it. */
  zero: number
  ticks: { value: number; y: number }[]
  bands: FlowBand[]
  /** The usual month's spending as a line across the plot; `null` without a baseline. */
  usualY: number | null
  /** The baselines of the two text rows under the plot. */
  labelY: number
  netY: number
}

/** The months a chart of `width` draws: all of them, or the last few when it is narrow. */
export const shownMonths = (months: FlowMonth[], width: number): FlowMonth[] =>
  width < NARROW_WIDTH ? months.slice(-NARROW_MONTHS) : months

/**
 * Per month an income bar beside a spending bar stacked mandatory (bottom) + flexible; the money axis starts at zero.
 * What stayed is not on that axis: it is a row of signed numbers under the month names.
 */
export function flowChartGeometry(months: FlowMonth[], width: number, usualSpent: number | null): FlowChartGeometry {
  const { height, left, right, top, labels, net, maxBar } = FLOW_CHART
  const plotBottom = height - labels - net
  const tallest = Math.max(0, ...months.flatMap((row) => [row.income, row.spent, row.forecast ?? 0]), usualSpent ?? 0)
  const scale = axisScale(0, tallest)
  const plotHeight = plotBottom - top
  const plotWidth = Math.max(1, width - left - right)
  const yOf = (value: number) => top + (1 - axisShare(scale, Math.max(0, value))) * plotHeight
  const zero = yOf(0)
  const band = months.length ? plotWidth / months.length : plotWidth
  const barWidth = Math.max(3, Math.min(maxBar, band * 0.34))
  const bar = (barLeft: number, from: number, to: number): Rect => ({
    x: barLeft,
    y: yOf(to),
    width: barWidth,
    height: Math.max(0, yOf(from) - yOf(to)),
  })
  const bands = months.map((row, index): FlowBand => {
    const center = left + band * index + band / 2
    const spentX = center + 1
    return {
      month: row.month,
      center,
      hit: { x: left + band * index, y: top, width: band, height: height - top },
      income: bar(center - barWidth - 1, 0, row.income),
      fixed: bar(spentX, 0, row.fixed),
      flexible: bar(spentX, row.fixed, row.spent),
      ahead: row.forecast !== null && row.forecast > row.spent ? bar(spentX, row.spent, row.forecast) : null,
      partial: row.partial,
      net: row.net,
    }
  })
  return {
    width,
    zero,
    ticks: scale.ticks.map((value) => ({ value, y: yOf(value) })),
    bands,
    usualY: usualSpent === null ? null : yOf(usualSpent),
    labelY: plotBottom + 15,
    netY: plotBottom + labels + 14,
  }
}
