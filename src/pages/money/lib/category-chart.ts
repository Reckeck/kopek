/**
 * Chart/Category burn-up (boards 475463, 476072), in px: a 56 px label column, 62 px over the plot for the readout,
 * the zero line 22 px over the bottom, the day ticks under it. The width and the height follow the card.
 */
export const CATEGORY_CHART = { left: 56, right: 10, top: 62, bottom: 22, phone: 222, desktop: 262 } as const

export interface CategoryPoint {
  x: number
  y: number
}

export interface CategoryGeometry {
  width: number
  height: number
  /** Y-axis ticks from the top: value and its y; the last is the zero line. */
  ticks: { value: number; y: number }[]
  /** «Потрачено»: the running total through the lived days. */
  actual: string
  /** The wash under it, down to the zero line. */
  area: string
  /** «Ровный темп»: the limit spent evenly, zero on the 1st to the limit on the month's last day. */
  even: string
  /** The limit's dashed line; `null` without a limit. */
  limit: number | null
  /** Every lived day on the line. */
  points: CategoryPoint[]
  /** Ticks under the axis: the 1st and every week after it, the last day named with its month. */
  dates: { index: number; x: number; last: boolean }[]
  zero: number
}

/** A round step for about three intervals: 4 000 for a top of 9 800, as on the board («0 · 4 · 8 · 12 тыс»). */
export function burnStep(top: number): number {
  const raw = (top || 1) / 3
  const power = 10 ** Math.floor(Math.log10(raw))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 4 ? 4 : scaled <= 5 ? 5 : 10
  return nice * power
}

/** The least gap, in days, a weekly tick keeps from the month's last day. */
const MIN_GAP = 4

/** Board: «1 · 8 · 15 · 22 · 30 ноя»: the 1st, a tick each week, the last day; a week too close to the end is dropped. */
export function dateTicks(count: number): { index: number; last: boolean }[] {
  const last = count - 1
  if (last < 0) return []
  const ticks: { index: number; last: boolean }[] = []
  for (let index = 0; last - index >= MIN_GAP; index += 7) ticks.push({ index, last: false })
  ticks.push({ index: last, last: true })
  return ticks
}

const path = (points: CategoryPoint[]) =>
  points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join('')

/**
 * The burn-up of a category's month: `spent` the running total of each lived day (the 1st first), `days` the month's
 * length, `limit` the month's limit (`null` without one).
 */
export function categoryGeometry(
  spent: readonly number[],
  days: number,
  limit: number | null,
  width: number,
  height: number,
): CategoryGeometry {
  const high = Math.max(...spent, limit ?? 0, 0)
  const step = burnStep(high)
  const top = Math.max(Math.ceil(high / step), 1) * step
  const plotWidth = width - CATEGORY_CHART.left - CATEGORY_CHART.right
  const plotHeight = height - CATEGORY_CHART.top - CATEGORY_CHART.bottom
  const last = Math.max(days - 1, 1)
  const xAt = (index: number) => CATEGORY_CHART.left + (index / last) * plotWidth
  // A refund larger than the purchases: the total is negative, the line rests on zero.
  const yAt = (value: number) => CATEGORY_CHART.top + ((top - Math.max(0, value)) / top) * plotHeight
  const zero = yAt(0)
  // The line starts from nothing at the month's start, then each lived day's total.
  const points = spent.map((value, index) => ({ x: xAt(index), y: yAt(value) }))
  const line = points.length ? [{ x: xAt(0), y: zero }, ...points] : []
  const ticks: CategoryGeometry['ticks'] = []
  for (let value = top; value >= 0; value -= step) ticks.push({ value, y: yAt(value) })
  return {
    width,
    height,
    ticks,
    actual: path(line),
    area: line.length ? `${path(line)}L${line.at(-1)?.x},${zero}L${line[0].x},${zero}Z` : '',
    even: limit === null ? '' : `M${xAt(0)},${zero}L${xAt(last)},${yAt(limit)}`,
    limit: limit === null ? null : yAt(limit),
    points,
    dates: dateTicks(days).map((tick) => ({ ...tick, x: xAt(tick.index) })),
    zero,
  }
}

/** The lived day nearest to `pointX` (px) on a month of `days` drawn `width` wide; `lived` caps it. */
export function categoryDayAt(pointX: number, days: number, lived: number, width: number): number {
  const last = Math.max(days - 1, 1)
  const plotWidth = width - CATEGORY_CHART.left - CATEGORY_CHART.right
  const index = Math.round(((pointX - CATEGORY_CHART.left) / plotWidth) * last)
  return Math.min(Math.max(lived - 1, 0), Math.max(0, index))
}
