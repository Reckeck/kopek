import { type ChartRange, isPeriod, keysInSpan } from '@/shared/lib/chart-span'

/**
 * Chart/Net worth of «Капитал» (boards 441287 phone, 441799 desktop): the capital at the end of each month as a dark
 * line over a soft fill, the same months a year earlier as a light dashed line, round ticks on the left and the
 * months under the axis. In px; only the width follows the card.
 */
export const CAPITAL_CHART = { width: 640, left: 48, right: 10, top: 16, bottom: 24 } as const

/** The range switch: 1М · 3М · 1Г · Всё. */
export const CAPITAL_RANGES = ['month', 'quarter', 'year', 'all'] as const
export type CapitalRange = (typeof CAPITAL_RANGES)[number]
/** How many month-end points a range draws: a month is the line from the last month's end to today. */
const RANGE_POINTS: Record<Exclude<CapitalRange, 'all'>, number> = { month: 2, quarter: 4, year: 12 }

export interface CapitalMonth {
  /** `YYYY-MM`. */
  month: string
  value: number
  /** The capital twelve months earlier; `null` before the history starts. */
  yearAgo: number | null
}

/**
 * The months of a range (a preset or a period of its own), each with its value a year earlier. Months before anything
 * was owned are left out.
 */
export function capitalMonths(points: readonly NetworthPoint[], range: ChartRange<CapitalRange>): CapitalMonth[] {
  const sorted = [...points].sort((left, right) => left.month.localeCompare(right.month))
  const first = sorted.findIndex((point) => hasAnything(point))
  if (first < 0) return []
  const all = sorted.map((point, index) => ({
    month: point.month.slice(0, 7),
    value: Number(point.net),
    yearAgo: index - 12 >= first ? Number(sorted[index - 12].net) : null,
  }))
  const live = all.slice(first)
  if (isPeriod(range)) return keysInSpan(live, (month) => month.month, range)
  return range === 'all' ? live : live.slice(-RANGE_POINTS[range])
}

function hasAnything(point: NetworthPoint): boolean {
  return [point.financial, point.non_financial, point.receivables, point.liabilities, point.payables].some(
    (value) => Number(value) !== 0,
  )
}

/** A round step for about three ticks over the span: 400 000 for 4 236 000 − 3 200 000. */
export function niceStep(span: number): number {
  const raw = (span || 1) / 3
  const power = 10 ** Math.floor(Math.log10(raw))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10
  return nice * power
}

export interface CapitalGeometry {
  width: number
  height: number
  line: string
  /** The line closed down to the axis, for the soft fill. */
  area: string
  /** The year-ago line, only over the months that have one. */
  yearAgo: string
  axis: number
  ticks: { value: number; y: number }[]
  points: { x: number; y: number }[]
  /** The months under the axis: every one when they fit, else every second, third… ending on the last. */
  labels: { index: number; x: number }[]
}

/** The smallest gap between two month labels, px. */
const LABEL_GAP = 40

export function capitalGeometry(
  months: readonly CapitalMonth[],
  width: number,
  height: number,
): CapitalGeometry | null {
  if (!months.length) return null
  const { left, right, top, bottom } = CAPITAL_CHART
  const values = months.flatMap((month) => (month.yearAgo === null ? [month.value] : [month.value, month.yearAgo]))
  const low = Math.min(...values)
  const high = Math.max(...values)
  const step = niceStep(high - low)
  const floor = Math.floor(low / step) * step
  const ceiling = Math.max(floor + step, Math.ceil(high / step) * step)
  const axis = height - bottom
  const yOf = (value: number) => top + ((ceiling - value) / (ceiling - floor)) * (axis - top)
  const last = months.length - 1
  const plot = width - left - right
  const xOf = (index: number) => left + (last === 0 ? plot / 2 : (index / last) * plot)
  const points = months.map((month, index) => ({ x: xOf(index), y: yOf(month.value) }))
  const line = pathOf(points)
  const area = `${line}L${points[last].x.toFixed(1)},${axis.toFixed(1)}L${points[0].x.toFixed(1)},${axis.toFixed(1)}Z`
  const past = months.flatMap((month, index) =>
    month.yearAgo === null ? [] : [{ x: xOf(index), y: yOf(month.yearAgo) }],
  )
  const ticks: { value: number; y: number }[] = []
  for (let value = ceiling; value >= floor - step / 2; value -= step) ticks.push({ value, y: yOf(value) })
  const every = Math.max(1, Math.ceil((LABEL_GAP * last) / Math.max(plot, 1)))
  const labels: { index: number; x: number }[] = []
  for (let index = last; index >= 0; index -= every) labels.unshift({ index, x: xOf(index) })
  return { width, height, line, area, yearAgo: past.length > 1 ? pathOf(past) : '', axis, ticks, points, labels }
}

function pathOf(points: readonly { x: number; y: number }[]): string {
  return points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join('')
}

/** The month under a pointer at `offset` px of a chart `width` px wide. */
export function capitalMonthAt(offset: number, count: number, width: number): number {
  const { left, right } = CAPITAL_CHART
  if (count <= 1) return 0
  const share = (offset - left) / (width - left - right)
  return Math.min(count - 1, Math.max(0, Math.round(share * (count - 1))))
}
