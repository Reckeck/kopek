import type { ChartColors } from '@/shared/lib/chart-theme'
import { axisMoney } from '@/shared/lib/chart-theme'
import type { ChartOption } from '@/shared/lib/echarts'
import { kitCategoryAxis, kitGrid, kitTooltip, kitValueAxis } from '@/shared/lib/echarts-kit'

export interface ProjectionInput {
  days: readonly ProjectionDay[]
  /** The lowest point of the line the chart is about (the draft's). */
  low: { date: string; balance: number }
  /** Draw the stored plan as its own line: the draft differs from it. */
  changed: boolean
  currency: string
  labels: { actual: string; before: string; after: string; low: string }
}

const dayNumber = (date: string) => String(Number(date.slice(8, 10)))

/** Day ticks: the 1st, every week, the last day. */
export function projectionTicks(total: number): number[] {
  const ticks: number[] = []
  for (let day = 1; total - day >= 4; day += 7) ticks.push(day)
  if (total > 0) ticks.push(total)
  return ticks
}

/** The three lines by day: what the accounts held (to today), then the stored plan and the draft from today on. */
export function projectionSeries(days: readonly ProjectionDay[]) {
  const lastActual = days.reduce((last, day, index) => (day.projected ? last : index), -1)
  const from = (index: number) => index >= lastActual
  return {
    actual: days.map((day) => (day.projected ? null : Number(day.before))),
    before: days.map((day, index) => (from(index) ? Number(day.before) : null)),
    after: days.map((day, index) => (from(index) ? Number(day.after) : null)),
    today: lastActual,
  }
}

/**
 * Q3 «Will I make it to payday?»: the balance of the shown accounts as steps (a balance jumps on an income or a
 * payment) — real days solid, the days ahead dashed; the stored plan as a quiet line under the draft's when they
 * differ; zero as the baseline, a dot at the lowest point.
 */
export function projectionOption(colors: ChartColors, input: ProjectionInput): ChartOption {
  const total = input.days.length
  const ticks = new Set(projectionTicks(total))
  const lines = projectionSeries(input.days)
  const line = { type: 'line' as const, step: 'end' as const, showSymbol: false, connectNulls: false }
  const values = [...lines.actual, ...lines.after, ...(input.changed ? lines.before : [])].filter(
    (value): value is number => value !== null,
  )
  const series: unknown[] = [
    {
      ...line,
      name: input.labels.actual,
      data: lines.actual,
      lineStyle: { color: colors.actual, width: 2 },
      itemStyle: { color: colors.actual },
      areaStyle: { color: colors.wash },
      z: 3,
    },
    {
      ...line,
      name: input.labels.after,
      data: lines.after,
      lineStyle: { color: colors.actual, width: 2, type: 'dashed' as const },
      itemStyle: { color: colors.actual },
      markLine: {
        silent: true,
        symbol: 'none',
        label: { show: false },
        lineStyle: { color: colors.border, width: 1, type: 'solid' as const },
        data: [{ yAxis: 0 }],
      },
      z: 3,
    },
    {
      type: 'scatter' as const,
      name: input.labels.low,
      silent: true,
      tooltip: { show: false },
      symbolSize: 9,
      data: [[dayNumber(input.low.date), input.low.balance]],
      itemStyle: {
        color: colors.popover,
        borderColor: input.low.balance < 0 ? colors.over : colors.actual,
        borderWidth: 2,
      },
      z: 4,
    },
  ]
  if (input.changed) {
    series.push({
      ...line,
      name: input.labels.before,
      data: lines.before,
      lineStyle: { color: colors.reference, width: 1.5, type: 'dotted' as const },
      itemStyle: { color: colors.reference },
      z: 2,
    })
  }
  return {
    animation: false,
    grid: { ...kitGrid(), top: 10 },
    xAxis: {
      ...kitCategoryAxis(
        colors,
        input.days.map((day) => dayNumber(day.date)),
      ),
      axisLabel: { interval: (index: number) => ticks.has(index + 1) },
    },
    yAxis: {
      ...kitValueAxis(colors),
      scale: false,
      min: Math.min(0, ...values) < 0 ? undefined : 0,
      splitNumber: 3,
      axisLabel: { formatter: (value: number) => axisMoney(value, input.currency) },
    },
    tooltip: {
      ...kitTooltip(colors),
      valueFormatter: (value: unknown) =>
        value === null || value === undefined ? '' : axisMoney(Number(value), input.currency),
    },
    series,
  } as ChartOption
}
