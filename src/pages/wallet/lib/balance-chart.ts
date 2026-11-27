import { type ChartRange, isPeriod, keysInSpan } from '@/shared/lib/chart-span'

/**
 * Chart/Balance of «Account — balance history» (boards 442549, 443248), in px: a 52 px label column, room over the
 * plot for the readout, the zero line over the dates. Only the width follows the card.
 */
export const BALANCE_CHART = { width: 650, height: 236, left: 52, right: 12, top: 64, bottom: 24 } as const

/** The range switch of the chart: 1М · 3М · 1Г · Всё. */
export const BALANCE_RANGES = ['month', 'quarter', 'year', 'all'] as const
export type BalanceRange = (typeof BALANCE_RANGES)[number]
const RANGE_DAYS: Record<Exclude<BalanceRange, 'all'>, number> = { month: 30, quarter: 91, year: 365 }

export interface BalanceDay {
  /** `YYYY-MM-DD`. */
  date: string
  value: number
}

export interface BalanceGeometry {
  width: number
  line: string
  /** The line closed down to the zero line, for the soft fill under it. */
  area: string
  zero: number
  /** Y-axis ticks from the top, the last one the zero line. */
  ticks: { value: number; y: number }[]
  points: { x: number; y: number }[]
  /** Date ticks under the axis: the first, two between and the last. */
  dates: { index: number; x: number }[]
}

/** The balance at the end of each day: the last point of the day wins. */
export function dailyBalances(points: readonly HistoryPoint[]): BalanceDay[] {
  const days = new Map<string, number>()
  for (const point of points) days.set(point.ts.slice(0, 10), Number(point.value_base))
  return [...days.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, value]) => ({ date, value }))
}

/** `YYYY-MM-DD` of a date `shift` days from `day`. */
function shiftDay(day: string, shift: number): string {
  const date = new Date(`${day}T12:00:00`)
  date.setDate(date.getDate() + shift)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/**
 * Every day from the first known one to `today`, each carrying the last balance known by then (the history only
 * has the days something changed); today is the account's `current` sum. No history: today alone.
 */
export function fillDays(days: readonly BalanceDay[], today: string, current: number): BalanceDay[] {
  const filled: BalanceDay[] = []
  let index = 0
  let value: number | null = null
  for (let date = days[0]?.date ?? today; date <= today; date = shiftDay(date, 1)) {
    while (index < days.length && days[index].date <= date) value = days[index++].value
    filled.push({ date, value: date === today ? current : (value ?? current) })
  }
  return filled
}

/** The days of a range ending `today` (`YYYY-MM-DD`); `all` keeps every day, a period of its own its days. */
export function daysInRange(days: readonly BalanceDay[], range: ChartRange<BalanceRange>, today: string): BalanceDay[] {
  if (isPeriod(range)) return keysInSpan(days, (day) => day.date, range)
  if (range === 'all') return [...days]
  const from = shiftDay(today, 1 - RANGE_DAYS[range])
  return days.filter((day) => day.date >= from && day.date <= today)
}

/** A round step for about three ticks over zero: 50 000 for a top of 150 000. */
function niceStep(span: number): number {
  const raw = span / 3
  const power = 10 ** Math.floor(Math.log10(raw || 1))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10
  return nice * power
}

export function balanceGeometry(
  days: readonly BalanceDay[],
  width: number = BALANCE_CHART.width,
): BalanceGeometry | null {
  if (!days.length) return null
  const { left, right, top, bottom, height } = BALANCE_CHART
  const values = days.map((day) => day.value)
  const low = Math.min(0, ...values)
  const step = niceStep(Math.max(...values, 0) - low)
  const ceiling = Math.max(step, Math.ceil(Math.max(...values) / step) * step)
  const floor = Math.floor(low / step) * step
  const plotBottom = height - bottom
  const yOf = (value: number) => top + ((ceiling - value) / (ceiling - floor || 1)) * (plotBottom - top)
  const last = days.length - 1
  const xOf = (index: number) =>
    left + (last === 0 ? (width - left - right) / 2 : (index / last) * (width - left - right))
  const points = days.map((day, index) => ({ x: xOf(index), y: yOf(day.value) }))
  const line = points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join('')
  const zero = yOf(0)
  const area = `${line}L${points[last].x.toFixed(1)},${zero.toFixed(1)}L${points[0].x.toFixed(1)},${zero.toFixed(1)}Z`
  const ticks: { value: number; y: number }[] = []
  for (let value = ceiling; value >= floor; value -= step) ticks.push({ value, y: yOf(value) })
  const marks = [...new Set([0, Math.round(last / 3), Math.round((2 * last) / 3), last])]
  return { width, line, area, zero, ticks, points, dates: marks.map((index) => ({ index, x: xOf(index) })) }
}

/** The day under a pointer at `offset` px of a chart `width` px wide. */
export function balanceDayAt(offset: number, count: number, width: number): number {
  const { left, right } = BALANCE_CHART
  if (count <= 1) return 0
  const share = (offset - left) / (width - left - right)
  return Math.min(count - 1, Math.max(0, Math.round(share * (count - 1))))
}
