import type { Forecast } from './forecast'

/**
 * Chart/Cash forecast 1108643, in px: a 56 px label column, 56 px over the plot for the readout,
 * the zero line at 184 of 206, the axis ticks and dates under it. Only the width follows the card.
 */
export const CHART = { width: 522, height: 206, left: 56, right: 10, top: 62, bottom: 22 } as const

export interface ForecastMarker {
  index: number
  x: number
  y: number
}

export interface ForecastGeometry {
  width: number
  /** The stepped balance line. */
  path: string
  /** The grey band of where the balance may stray (balance ± spread). */
  band: string
  /** Y-axis ticks from the top: value and its y; the last is the zero line. */
  ticks: { value: number; y: number }[]
  /** Numbered circles at each planned payment, beside its step. */
  markers: ForecastMarker[]
  low: { x: number; y: number }
  /** The «не ниже» line, when a threshold is set and fits the scale. */
  floor: number | null
  /** Every day of the line, for the readout under the pointer. */
  points: { x: number; y: number }[]
  /** Ticks under the axis: the start, each 1st of a month, the end, and weekly ones between. */
  dates: { date: string; x: number; month: boolean }[]
}

/** A round step for about four ticks: 50 000 for a span of 150 000. */
function niceStep(span: number): number {
  const raw = span / 3
  const power = 10 ** Math.floor(Math.log10(raw || 1))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10
  return nice * power
}

/** Days between date ticks, and the least gap a weekly tick keeps from the next anchor. */
const WEEK = 7
const MIN_GAP = 5

/**
 * Board: «18 ноя · 25 · 1 дек · 8 · 18 дек». The ends and each 1st of a month are named anchors (a 1st
 * too close to an end is dropped); weekly ticks fill the gaps between them.
 */
export function dateTicks(dates: string[]): { index: number; month: boolean }[] {
  const last = dates.length - 1
  if (last < 0) return []
  const firsts = dates.flatMap((date, index) =>
    date.endsWith('-01') && index >= MIN_GAP && last - index >= MIN_GAP ? [index] : [],
  )
  const anchors = last === 0 ? [0] : [0, ...firsts, last]
  return anchors.flatMap((anchor, position) => {
    const ticks = [{ index: anchor, month: true }]
    const next = anchors[position + 1]
    if (next === undefined) return ticks
    for (let index = anchor + WEEK; next - index >= MIN_GAP; index += WEEK) ticks.push({ index, month: false })
    return ticks
  })
}

/** Where a marker sits: on the line, in the middle of the step its operation makes (owner, 27.11 — a marker floating
 * above a short step read as detached from the line). */
function markerY(before: number, after: number): number {
  return (before + after) / 2
}

export function forecastGeometry(
  forecast: Forecast,
  width: number = CHART.width,
  floor: number | null = null,
): ForecastGeometry {
  const values = forecast.points.flatMap((point) => [point.balance + point.spread, point.balance - point.spread])
  const step = niceStep(Math.max(...values, 0) - Math.min(...values, 0))
  const top = Math.ceil(Math.max(...values, step) / step) * step
  const bottom = Math.floor(Math.min(...values, 0) / step) * step
  const plotWidth = width - CHART.left - CHART.right
  const plotHeight = CHART.height - CHART.top - CHART.bottom
  const last = Math.max(forecast.points.length - 1, 1)
  const xAt = (index: number) => CHART.left + (index / last) * plotWidth
  const yAt = (value: number) => CHART.top + ((top - value) / (top - bottom || 1)) * plotHeight

  let path = ''
  forecast.points.forEach((point, index) => {
    const left = xAt(index)
    const height = yAt(point.balance)
    path += index === 0 ? `M${left},${height}` : `H${left}V${height}`
  })
  const upper = forecast.points.map((point, index) => `${xAt(index)},${yAt(point.balance + point.spread)}`)
  const lower = forecast.points.map((point, index) => `${xAt(index)},${yAt(point.balance - point.spread)}`).reverse()
  const band = `M${[...upper, ...lower].join('L')}Z`

  const ticks: ForecastGeometry['ticks'] = []
  for (let value = top; value >= bottom; value -= step) ticks.push({ value, y: yAt(value) })

  const indexOf = (date: string) =>
    Math.max(
      0,
      forecast.points.findIndex((point) => point.date === date),
    )
  const markers = forecast.events.map((event) => {
    const index = indexOf(event.date)
    const before = yAt(forecast.points[Math.max(index - 1, 0)].balance)
    return { index: event.index, x: xAt(index), y: markerY(before, yAt(forecast.points[index].balance)) }
  })
  const lowIndex = indexOf(forecast.min.date)
  const dates = dateTicks(forecast.points.map((point) => point.date)).map((tick) => ({
    date: forecast.points[tick.index].date,
    x: xAt(tick.index),
    month: tick.month,
  }))
  const points = forecast.points.map((point, index) => ({ x: xAt(index), y: yAt(point.balance) }))
  return {
    width,
    path,
    band,
    ticks,
    markers,
    low: { x: xAt(lowIndex), y: yAt(forecast.min.balance) },
    floor: floor !== null && floor <= top && floor >= bottom ? yAt(floor) : null,
    points,
    dates,
  }
}

/** The day nearest to `pointX` (px) on a line of `count` days drawn `width` wide. */
export function dayAt(pointX: number, count: number, width: number = CHART.width): number {
  const last = Math.max(count - 1, 1)
  const plotWidth = width - CHART.left - CHART.right
  return Math.min(last, Math.max(0, Math.round(((pointX - CHART.left) / plotWidth) * last)))
}
