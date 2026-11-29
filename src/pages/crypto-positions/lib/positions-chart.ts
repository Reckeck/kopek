/**
 * «Результат по всем позициям», the chart: what the positions held over time (`crypto_positions_value_history`) as a
 * line over a soft fill, with «вложено» as a dashed line. Points sit where an operation happened, so x follows the
 * clock, not the point's index. In px; only the width follows the card.
 */
export const POSITIONS_CHART = { width: 520, left: 48, right: 10, top: 16, bottom: 24 } as const

export interface PositionsSeriesPoint {
  /** RFC3339. */
  ts: string
  time: number
  value: number
  invested: number
}

/** The core's points as numbers, oldest first; a point with an unreadable date or amount is dropped. */
export function positionsSeries(points: readonly CryptoPositionValuePoint[]): PositionsSeriesPoint[] {
  return points
    .map((point) => ({
      ts: point.at,
      time: Date.parse(point.at),
      value: Number(point.value_usd),
      invested: Number(point.invested_usd),
    }))
    .filter((point) => Number.isFinite(point.time) && Number.isFinite(point.value) && Number.isFinite(point.invested))
    .sort((left, right) => left.time - right.time)
}

/** A round step for about three ticks over the span: 25 000 for 100 000 … 200 000. */
export function niceStep(span: number): number {
  const raw = (span || 1) / 3
  const power = 10 ** Math.floor(Math.log10(raw))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10
  return nice * power
}

export interface PositionsGeometry {
  width: number
  axis: number
  line: string
  area: string
  invested: string
  ticks: { value: number; y: number }[]
  points: { x: number; y: number }[]
  /** The first, the middle and the last moment under the axis. */
  labels: { ts: string; x: number }[]
}

export function positionsGeometry(
  series: readonly PositionsSeriesPoint[],
  width: number,
  height: number,
): PositionsGeometry | null {
  if (series.length < 2) return null
  const { left, right, top, bottom } = POSITIONS_CHART
  const values = series.flatMap((point) => [point.value, point.invested])
  const low = Math.min(0, ...values)
  const high = Math.max(...values)
  const step = niceStep(high - low)
  const floor = Math.floor(low / step) * step
  const ceiling = Math.max(floor + step, Math.ceil(high / step) * step)
  const axis = height - bottom
  const yOf = (value: number) => top + ((ceiling - value) / (ceiling - floor)) * (axis - top)
  const first = series[0].time
  const span = series[series.length - 1].time - first || 1
  const plot = width - left - right
  const xOf = (time: number) => left + ((time - first) / span) * plot
  const path = (pick: (point: PositionsSeriesPoint) => number) =>
    series
      .map((point, index) => `${index ? 'L' : 'M'}${xOf(point.time).toFixed(1)},${yOf(pick(point)).toFixed(1)}`)
      .join('')
  const line = path((point) => point.value)
  const ticks: { value: number; y: number }[] = []
  for (let value = ceiling; value >= floor - step / 2; value -= step) ticks.push({ value, y: yOf(value) })
  const middle = series[Math.floor((series.length - 1) / 2)]
  const labelled =
    series.length > 2 ? [series[0], middle, series[series.length - 1]] : [series[0], series[series.length - 1]]
  return {
    width,
    axis,
    line,
    area: `${line}L${xOf(series[series.length - 1].time).toFixed(1)},${axis.toFixed(1)}L${xOf(first).toFixed(1)},${axis.toFixed(1)}Z`,
    invested: path((point) => point.invested),
    ticks,
    points: series.map((point) => ({ x: xOf(point.time), y: yOf(point.value) })),
    labels: labelled.map((point) => ({ ts: point.ts, x: xOf(point.time) })),
  }
}

/** The point nearest to a pointer at `offset` px of a chart `width` px wide. */
export function positionsPointAt(series: readonly PositionsSeriesPoint[], offset: number, width: number): number {
  const { left, right } = POSITIONS_CHART
  if (series.length <= 1) return 0
  const first = series[0].time
  const span = series[series.length - 1].time - first || 1
  const moment = first + ((offset - left) / (width - left - right)) * span
  let best = 0
  series.forEach((point, index) => {
    if (Math.abs(point.time - moment) < Math.abs(series[best].time - moment)) best = index
  })
  return best
}
