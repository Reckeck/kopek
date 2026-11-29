/** The «Money for 30 days» line (boards 459404, 460443): the everyday balance stepped by every planned payment. */

export interface ForecastEvent {
  /** 1-based number of the marker on the chart. */
  index: number
  date: string
  title: string
  amount: number
}

export interface ForecastPoint {
  date: string
  balance: number
  /** How far the balance may stray either way by then: the grey band, wider the further ahead. */
  spread: number
}

export interface Forecast {
  points: ForecastPoint[]
  events: ForecastEvent[]
  /** The lowest balance of the span and the first day it is reached. */
  min: ForecastPoint
  /** The first income after the lowest day: «зарплата придёт 5-го». */
  recovery: ForecastEvent | null
}

const DAY_MS = 86_400_000
/** The band's half-width grows by this share of a day's spending per day ahead. */
const SPREAD_PER_DAY = 0.3

/** `YYYY-MM-DD` plus `days`, at noon so no time zone moves the date. */
export function addDays(date: string, days: number): string {
  const moved = new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY_MS)
  return moved.toISOString().slice(0, 10)
}

/**
 * One point a day from `today` for `days` days: the start balance, then each day's planned money in
 * and out (`items` with a signed amount) and `perDay` of everyday spending from tomorrow on. Items
 * without an amount (a reminder) do not move the line.
 */
export function buildForecast(
  start: number,
  items: Pick<UpcomingItem, 'date' | 'title' | 'amount'>[],
  today: string,
  days = 30,
  perDay = 0,
): Forecast {
  const last = addDays(today, days)
  const events: ForecastEvent[] = items
    .filter((item) => item.amount !== null && item.date >= today && item.date <= last)
    .map((item) => ({ date: item.date, title: item.title, amount: Number(item.amount) }))
    .filter((item) => Number.isFinite(item.amount) && item.amount !== 0)
    .sort((left, right) => left.date.localeCompare(right.date))
    .map((item, position) => ({ ...item, index: position + 1 }))

  const points: ForecastPoint[] = []
  let balance = start
  for (let offset = 0; offset <= days; offset += 1) {
    const date = addDays(today, offset)
    if (offset > 0) balance -= perDay
    for (const event of events) if (event.date === date) balance += event.amount
    points.push({ date, balance, spread: perDay * offset * SPREAD_PER_DAY })
  }
  const min = points.reduce((lowest, point) => (point.balance < lowest.balance ? point : lowest), points[0])
  const recovery = events.find((event) => event.date > min.date && event.amount > 0) ?? null
  return { points, events, min, recovery }
}

/** The first run of days the line spends under `floor`: «1–4 декабря ниже порога». */
export function belowFloor(forecast: Forecast, floor: number | null): { start: string; end: string } | null {
  if (floor === null) return null
  const first = forecast.points.findIndex((point) => point.balance < floor)
  if (first < 0) return null
  let last = first
  while (last + 1 < forecast.points.length && forecast.points[last + 1].balance < floor) last += 1
  return { start: forecast.points[first].date, end: forecast.points[last].date }
}
