import type { Forecast } from './forecast'

/** Drawing units of the «Деньги на 30 дней» chart; the SVG scales to its box. */
export const CHART = { width: 600, height: 200, left: 56, right: 8, top: 12, bottom: 24 } as const

export interface ForecastGeometry {
  /** The stepped balance line. */
  path: string
  /** Y-axis ticks from the top: value and its y. */
  ticks: { value: number; y: number }[]
  /** Numbered circles at each planned payment. */
  markers: { index: number; x: number; y: number }[]
  low: { x: number; y: number }
  /** Every day of the line, for the readout under the pointer. */
  points: { x: number; y: number }[]
  /** X positions of the dates under the axis: first, a few between, last. */
  dates: { date: string; x: number }[]
}

/** A round step for about four ticks: 50 000 for a span of 150 000. */
function niceStep(span: number): number {
  const raw = span / 3
  const power = 10 ** Math.floor(Math.log10(raw || 1))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10
  return nice * power
}

export function forecastGeometry(forecast: Forecast): ForecastGeometry {
  const values = forecast.points.map((point) => point.balance)
  const step = niceStep(Math.max(...values, 0) - Math.min(...values, 0))
  const top = Math.ceil(Math.max(...values, step) / step) * step
  const bottom = Math.floor(Math.min(...values, 0) / step) * step
  const plotWidth = CHART.width - CHART.left - CHART.right
  const plotHeight = CHART.height - CHART.top - CHART.bottom
  const last = Math.max(forecast.points.length - 1, 1)
  const xAt = (index: number) => CHART.left + (index / last) * plotWidth
  const yAt = (value: number) => CHART.top + ((top - value) / (top - bottom || 1)) * plotHeight

  let path = ''
  forecast.points.forEach((point, index) => {
    const left = xAt(index)
    const top = yAt(point.balance)
    path += index === 0 ? `M${left},${top}` : `H${left}V${top}`
  })

  const ticks: ForecastGeometry['ticks'] = []
  for (let value = top; value >= bottom; value -= step) ticks.push({ value, y: yAt(value) })

  const indexOf = (date: string) =>
    Math.max(
      0,
      forecast.points.findIndex((point) => point.date === date),
    )
  const markers = forecast.events.map((event) => {
    const index = indexOf(event.date)
    return { index: event.index, x: xAt(index), y: yAt(forecast.points[index].balance) }
  })
  const lowIndex = indexOf(forecast.min.date)
  const dates = [0, 7, 14, 21, last]
    .filter((index) => index <= last)
    .map((index) => ({ date: forecast.points[index].date, x: xAt(index) }))
  const points = forecast.points.map((point, index) => ({ x: xAt(index), y: yAt(point.balance) }))
  return { path, ticks, markers, low: { x: xAt(lowIndex), y: yAt(forecast.min.balance) }, points, dates }
}

/** The day nearest to `pointX` (chart units) on a line of `count` days. */
export function dayAt(pointX: number, count: number): number {
  const last = Math.max(count - 1, 1)
  const plotWidth = CHART.width - CHART.left - CHART.right
  return Math.min(last, Math.max(0, Math.round(((pointX - CHART.left) / plotWidth) * last)))
}
