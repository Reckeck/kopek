/**
 * Chart/Budget burn-down (boards 475205, 996696), in px: a 56 px label column, 62 px over the plot for the readout,
 * the zero line 22 px over the bottom, the day ticks under it. Only the width follows the card.
 */
export const PACE_CHART = { width: 318, height: 230, left: 56, right: 10, top: 62, bottom: 22 } as const

/** One day of the month on the chart: what is left after it, and whether that is still a forecast. */
export interface PaceDay {
  date: string
  left: number
  forecast: boolean
}

export interface PacePoint {
  x: number
  y: number
}

export interface PaceGeometry {
  width: number
  /** Y-axis ticks from the top: value and its y; the last is the zero line. */
  ticks: { value: number; y: number }[]
  /** «Осталось»: the solid line through the days already lived. */
  actual: string
  /** The wash under it, down to the zero line. */
  area: string
  /** «Прогноз»: today's rest spread to the month's end, dashed. */
  forecast: string
  /** «План»: the month's pool spent evenly, from the first day to zero on the last. */
  plan: string
  /** Every day of the month, for the readout and the markers. */
  points: PacePoint[]
  /** Today on the line (the last lived day). */
  today: number
  /** Ticks under the axis: the 1st and every week after it, the last day named with its month. */
  dates: { index: number; x: number; last: boolean }[]
  zero: number
}

/** A round step for about three ticks over the span: 30 000 for a span of 90 000. */
export function niceStep(span: number): number {
  const raw = span / 3
  const power = 10 ** Math.floor(Math.log10(raw || 1))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 3 ? 3 : scaled <= 5 ? 5 : 10
  return nice * power
}

/** The least gap, in days, a weekly tick keeps from the month's last day. */
const MIN_GAP = 4

/** Board: «1 · 8 · 15 · 22 · 30 ноя»: the 1st, a tick each week, the last day; a week too close to the end is dropped. */
export function paceDateTicks(count: number): { index: number; last: boolean }[] {
  const last = count - 1
  if (last < 0) return []
  const ticks: { index: number; last: boolean }[] = []
  for (let index = 0; last - index >= MIN_GAP; index += 7) ticks.push({ index, last: false })
  ticks.push({ index: last, last: true })
  return ticks
}

const path = (points: PacePoint[]) => points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join('')

/**
 * The burn-down of the month's pool: `days` in order (every day of the month), `budget` the pool at its start.
 * The lived days (not `forecast`) make the solid line and its wash; from the last of them the forecast runs on.
 */
export function paceGeometry(days: readonly PaceDay[], budget: number, width: number = PACE_CHART.width): PaceGeometry {
  const values = [budget, ...days.map((day) => day.left)]
  const high = Math.max(...values, 0)
  const low = Math.min(...values, 0)
  const step = niceStep(high - low || 1)
  const top = Math.ceil(high / step) * step || step
  const bottom = Math.floor(low / step) * step
  const plotWidth = width - PACE_CHART.left - PACE_CHART.right
  const plotHeight = PACE_CHART.height - PACE_CHART.top - PACE_CHART.bottom
  const last = Math.max(days.length - 1, 1)
  const xAt = (index: number) => PACE_CHART.left + (index / last) * plotWidth
  const yAt = (value: number) => PACE_CHART.top + ((top - value) / (top - bottom || 1)) * plotHeight

  const points = days.map((day, index) => ({ x: xAt(index), y: yAt(day.left) }))
  const lived = days.findIndex((day) => day.forecast)
  const today = lived === -1 ? days.length - 1 : Math.max(lived - 1, 0)
  const past = points.slice(0, today + 1)
  const zero = yAt(0)
  const ticks: PaceGeometry['ticks'] = []
  for (let value = top; value >= bottom; value -= step) ticks.push({ value, y: yAt(value) })
  return {
    width,
    ticks,
    actual: path(past),
    area: past.length ? `${path(past)}L${past.at(-1)?.x},${zero}L${past[0].x},${zero}Z` : '',
    forecast: lived === -1 ? '' : path(points.slice(today)),
    plan: `M${xAt(0)},${yAt(budget)}L${xAt(last)},${zero}`,
    points,
    today,
    dates: paceDateTicks(days.length).map((tick) => ({ ...tick, x: xAt(tick.index) })),
    zero,
  }
}

/** The day nearest to `pointX` (px) on a month of `count` days drawn `width` wide. */
export function paceDayAt(pointX: number, count: number, width: number = PACE_CHART.width): number {
  const last = Math.max(count - 1, 1)
  const plotWidth = width - PACE_CHART.left - PACE_CHART.right
  return Math.min(last, Math.max(0, Math.round(((pointX - PACE_CHART.left) / plotWidth) * last)))
}
