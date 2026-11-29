import type { DebtMove } from './debt-moves'

/**
 * Chart/Debt (boards 858478, 1013767), in px: a 56 px label column, 62 px over the plot for the readout, the zero
 * line 22 px over the bottom with the day ticks under it. Only the width follows the card.
 */
export const DEBT_CHART = { width: 318, height: 220, left: 56, right: 10, top: 62, bottom: 22 } as const

/** One day of the month: the debt at its end (`null` after today), and the debt operations that day. */
export interface DebtDay {
  date: string
  balance: number | null
  moves: DebtMove[]
}

/** A numbered debt operation of the month («① 2-е: вы одолжили 10 000 ₽»). */
export interface DebtMarker {
  index: number
  day: number
  move: DebtMove
}

const pad = (value: number) => String(value).padStart(2, '0')

/** The local `YYYY-MM-DD` of an RFC 3339 moment. */
export function dayOf(at: string): string {
  const date = new Date(at)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * The month of `today` day by day: the debt now (`net`) walked back through this month's operations gives where it
 * stood on the 1st; each lived day then adds its own operations. Days after today have no balance.
 */
export function debtMonth(moves: readonly DebtMove[], net: number, today: string): DebtDay[] {
  const month = today.slice(0, 7)
  const [year, monthNumber] = month.split('-').map(Number) as [number, number]
  const count = new Date(year, monthNumber, 0).getDate()
  const inMonth = moves.filter((move) => dayOf(move.at).startsWith(month))
  let balance = net - inMonth.reduce((sum, move) => sum + move.change, 0)
  return Array.from({ length: count }, (_, index) => {
    const date = `${month}-${pad(index + 1)}`
    const own = inMonth.filter((move) => dayOf(move.at) === date)
    balance += own.reduce((sum, move) => sum + move.change, 0)
    return { date, balance: date <= today ? balance : null, moves: own }
  })
}

/** The month's operations numbered in order. */
export function debtMarkers(days: readonly DebtDay[]): DebtMarker[] {
  return days
    .flatMap((day, dayIndex) => day.moves.map((move) => ({ day: dayIndex + 1, move })))
    .map((marker, index) => ({ ...marker, index: index + 1 }))
}

/** A round step for about three ticks over the span: 4 000 for a span of 12 000. */
function niceStep(span: number): number {
  const raw = span / 3
  const power = 10 ** Math.floor(Math.log10(raw || 1))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 3 ? 3 : scaled <= 5 ? 5 : 10
  return nice * power
}

/** Board: «1 · 8 · 15 · 22 · 30 ноя»: the 1st, every week, the last day; a week closer than 4 days to it is dropped. */
function dateTicks(count: number): { index: number; last: boolean }[] {
  const last = count - 1
  if (last < 0) return []
  const ticks: { index: number; last: boolean }[] = []
  for (let index = 0; last - index >= 4; index += 7) ticks.push({ index, last: false })
  ticks.push({ index: last, last: true })
  return ticks
}

export interface DebtGeometry {
  width: number
  ticks: { value: number; y: number }[]
  /** The debt as steps: flat through a day, a jump at the next day's operations. */
  line: string
  points: Array<{ x: number; y: number } | null>
  today: number
  dates: { index: number; x: number; last: boolean }[]
  zero: number
  /** Where each marker sits: on the step it starts. */
  markers: Array<{ index: number; x: number; y: number }>
}

/** The step line of the debt over the month; the sign is kept, so what I owe draws under zero. */
export function debtGeometry(
  days: readonly DebtDay[],
  markers: readonly DebtMarker[],
  width: number = DEBT_CHART.width,
): DebtGeometry | null {
  const lived = days.filter((day) => day.balance !== null)
  if (!lived.length) return null
  const values = lived.map((day) => day.balance as number)
  const high = Math.max(...values, 0)
  const low = Math.min(...values, 0)
  const step = niceStep(high - low || 1)
  // Room over the highest step for its marker (board: 10 000 under a 12 тыс top line).
  const top = (Math.ceil(high / step) + (high > 0 && high % step === 0 ? 1 : 0)) * step || step
  const bottom = Math.floor(low / step) * step
  const plotWidth = width - DEBT_CHART.left - DEBT_CHART.right
  const plotHeight = DEBT_CHART.height - DEBT_CHART.top - DEBT_CHART.bottom
  const last = Math.max(days.length - 1, 1)
  const xAt = (index: number) => DEBT_CHART.left + (index / last) * plotWidth
  const yAt = (value: number) => DEBT_CHART.top + ((top - value) / (top - bottom || 1)) * plotHeight
  const points = days.map((day, index) => (day.balance === null ? null : { x: xAt(index), y: yAt(day.balance) }))
  const today = lived.length - 1
  const start = yAt((values[0] as number) - (days[0]?.moves.reduce((sum, move) => sum + move.change, 0) ?? 0))
  const line = points.reduce(
    (path, point, index) => {
      if (!point) return path
      const previous = index ? points[index - 1] : null
      return `${path}L${point.x},${previous ? previous.y : start}L${point.x},${point.y}`
    },
    `M${xAt(0)},${start}`,
  )
  const ticks: DebtGeometry['ticks'] = []
  for (let value = top; value >= bottom; value -= step) ticks.push({ value, y: yAt(value) })
  const placed = markers.flatMap((marker) => {
    const point = points[marker.day - 1]
    return point ? [{ index: marker.index, x: point.x, y: point.y }] : []
  })
  return {
    width,
    ticks,
    line,
    points,
    today,
    dates: dateTicks(days.length).map((tick) => ({ ...tick, x: xAt(tick.index) })),
    zero: yAt(0),
    markers: placed,
  }
}

/** The day nearest to `pointX` (px), kept to the lived days. */
export function debtDayAt(pointX: number, count: number, today: number, width: number = DEBT_CHART.width): number {
  const last = Math.max(count - 1, 1)
  const plotWidth = width - DEBT_CHART.left - DEBT_CHART.right
  return Math.min(today, Math.max(0, Math.round(((pointX - DEBT_CHART.left) / plotWidth) * last)))
}
