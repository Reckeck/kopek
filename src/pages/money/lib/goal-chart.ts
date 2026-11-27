import { addMonths, monthsBetween } from './goal-view'

/**
 * Chart/Goal projection (boards 529326, 995440), in px: a 56 px label column, 62 px over the plot for the readout, the
 * zero line 22 px over the bottom with the month ticks under it. The width follows the card.
 */
export const GOAL_CHART = { left: 56, right: 8, top: 62, bottom: 22, phone: 210, desktop: 200, tickGap: 44 } as const

export interface GoalPoint {
  x: number
  y: number
}

export interface GoalChartInput {
  /** The saved sum at the end of each month from the start to now. */
  series: readonly { month: string; value: number }[]
  /** The month the chart runs to (`YYYY-MM`). */
  end: string
  target: number
  /** «Нужный темп» runs to the target at the end; off without a deadline. */
  needed: boolean
  /** «Текущий темп»: a month's gain now. */
  pace: number
  width: number
  height: number
}

export interface GoalGeometry {
  width: number
  height: number
  /** Y-axis ticks from the top; the last is the zero line. */
  ticks: { value: number; y: number }[]
  /** «Накоплено» and its wash. */
  saved: string
  area: string
  /** The dashed paces from today's point. */
  needed: string
  current: string
  /** The target's reference line. */
  goal: number
  points: GoalPoint[]
  /** Month ticks: the start, today, half way on, the end. */
  months: { month: string; x: number; last: boolean }[]
  zero: number
}

/** A round step for about four intervals: 50 000 for a target of 180 000, as on the board («0 · 50 · … · 200 тыс»). */
export function goalStep(top: number): number {
  const raw = (top || 1) / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10
  return nice * power
}

const path = (points: readonly GoalPoint[]) =>
  points.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join('')

/** The month ticks at `xAt`: the start, today, half way to the end and the end, none closer than a label's width. */
function monthTicks(start: string, now: string, end: string, xAt: (month: string) => number) {
  const middle = addMonths(now, Math.round(monthsBetween(now, end) / 2))
  const ticks: GoalGeometry['months'] = []
  for (const month of [start, now, middle, end]) {
    const left = xAt(month)
    const last = month === end
    const previous = ticks.at(-1)
    if (previous && left - previous.x < GOAL_CHART.tickGap) {
      if (!last) continue
      ticks.pop()
    }
    ticks.push({ month, x: left, last })
  }
  return ticks
}

/** The projection of a goal: the saved line up to now, the paces from there to the end, the target's line. */
export function goalGeometry(input: GoalChartInput): GoalGeometry | null {
  const first = input.series[0]
  const today = input.series.at(-1)
  if (!first || !today) return null
  const span = Math.max(1, monthsBetween(first.month, input.end))
  const plotWidth = input.width - GOAL_CHART.left - GOAL_CHART.right
  const plotHeight = input.height - GOAL_CHART.top - GOAL_CHART.bottom
  const xAt = (month: string) => GOAL_CHART.left + (monthsBetween(first.month, month) / span) * plotWidth
  const high = Math.max(input.target, ...input.series.map((point) => point.value))
  const step = goalStep(high)
  const top = Math.max(Math.ceil(high / step), 1) * step
  const yAt = (value: number) => GOAL_CHART.top + ((top - value) / top) * plotHeight
  const zero = yAt(0)
  const points = input.series.map((point) => ({ x: xAt(point.month), y: yAt(point.value) }))
  const here = points[points.length - 1]
  const endX = xAt(input.end)
  const left = Math.max(0, input.target - today.value)
  let current = ''
  if (input.pace > 0 && left > 0) {
    const toEnd = monthsBetween(today.month, input.end)
    const months = Math.min(toEnd, left / input.pace)
    const reach = here.x + (months / Math.max(toEnd, 1)) * (endX - here.x)
    current = path([here, { x: reach, y: yAt(today.value + input.pace * months) }])
  }
  const ticks: GoalGeometry['ticks'] = []
  for (let value = top; value >= 0; value -= step) ticks.push({ value, y: yAt(value) })
  const area = points.length > 1 ? `${path(points)}L${here.x},${zero}L${points[0].x},${zero}Z` : ''
  return {
    width: input.width,
    height: input.height,
    ticks,
    saved: path(points),
    area,
    needed: input.needed && left > 0 ? path([here, { x: endX, y: yAt(input.target) }]) : '',
    current,
    goal: yAt(input.target),
    points,
    months: monthTicks(first.month, today.month, input.end, xAt),
    zero,
  }
}

/** The month of the saved line nearest to `pointX` (px) on a chart `width` wide running `span` months. */
export function goalMonthAt(pointX: number, span: number, lived: number, width: number): number {
  const plotWidth = width - GOAL_CHART.left - GOAL_CHART.right
  const index = Math.round(((pointX - GOAL_CHART.left) / plotWidth) * Math.max(span, 1))
  return Math.min(Math.max(lived - 1, 0), Math.max(0, index))
}
