import type { ChartColors } from '@/shared/lib/chart-theme'
import { axisMoney } from '@/shared/lib/chart-theme'
import type { ChartOption } from '@/shared/lib/echarts'
import { kitCategoryAxis, kitGrid, kitTooltip, kitValueAxis } from '@/shared/lib/echarts-kit'

/** Fewer lived days than this and the chart gives way to its numbers in a sentence. */
export const MIN_CHART_DAYS = 3

export interface CumulativeNow {
  /** The last lived day. */
  day: number
  spent: number
  /** The usual month by the same day; `null` without a baseline. */
  usual: number | null
  /** `spent − usual`: positive — more than usual. */
  delta: number | null
}

/** Where the running total stands on the last lived day; `null` before the month has one. */
export function cumulativeNow(days: readonly CumDay[]): CumulativeNow | null {
  const lived = days.filter((entry) => entry.spent !== null)
  const last = lived.at(-1)
  if (!last) return null
  const spent = Number(last.spent)
  const usual = last.usual === null ? null : Number(last.usual)
  return { day: last.day, spent, usual, delta: usual === null ? null : spent - usual }
}

/** Enough lived days to draw a line. */
export const cumulativeDrawn = (days: readonly CumDay[]): boolean =>
  days.filter((entry) => entry.spent !== null).length >= MIN_CHART_DAYS

/** Day ticks: the 1st, every week, the last day. */
export function dayTicks(total: number): number[] {
  const ticks: number[] = []
  for (let day = 1; total - day >= 4; day += 7) ticks.push(day)
  if (total > 0) ticks.push(total)
  return ticks
}

export interface CumulativeInput {
  days: readonly CumDay[]
  limit: number | null
  currency: string
  /** Mark the last lived day (the running month). */
  today: boolean
  labels: { actual: string; usual: string; limit: string }
}

/**
 * Q2a «Am I spending more than usual?»: two lines that only grow — this month solid up to the last lived day (the
 * days ahead are not drawn), the usual month dotted over the whole month — the limit as a dashed level and a dot at
 * today. The money axis starts at zero.
 */
export function cumulativeOption(colors: ChartColors, input: CumulativeInput): ChartOption {
  const total = input.days.length
  const ticks = new Set(dayTicks(total))
  const now = cumulativeNow(input.days)
  const hasUsual = input.days.some((entry) => entry.usual !== null)
  const line = { type: 'line' as const, showSymbol: false, connectNulls: false }
  const series: unknown[] = [
    {
      ...line,
      name: input.labels.actual,
      data: input.days.map((entry) => (entry.spent === null ? null : Number(entry.spent))),
      lineStyle: { color: colors.actual, width: 2 },
      itemStyle: { color: colors.actual },
      areaStyle: { color: colors.wash },
      z: 3,
    },
  ]
  if (hasUsual) {
    series.push({
      ...line,
      name: input.labels.usual,
      data: input.days.map((entry) => (entry.usual === null ? null : Number(entry.usual))),
      lineStyle: { color: colors.reference, width: 1.5, type: 'dotted' as const },
      itemStyle: { color: colors.reference },
      z: 2,
    })
  }
  if (input.limit !== null) {
    series.push({
      ...line,
      name: input.labels.limit,
      silent: true,
      data: input.days.map(() => input.limit),
      lineStyle: { color: colors.over, width: 1, type: 'dashed' as const },
      itemStyle: { color: colors.over },
      z: 1,
    })
  }
  if (input.today && now) {
    series.push({
      type: 'scatter' as const,
      name: input.labels.actual,
      silent: true,
      tooltip: { show: false },
      symbolSize: 9,
      data: [[String(now.day), now.spent]],
      itemStyle: { color: colors.popover, borderColor: colors.actual, borderWidth: 2 },
      z: 4,
    })
  }
  return {
    animation: false,
    grid: { ...kitGrid(), top: 10 },
    xAxis: {
      ...kitCategoryAxis(
        colors,
        input.days.map((entry) => String(entry.day)),
      ),
      axisLabel: { interval: (index: number) => ticks.has(index + 1) },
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
