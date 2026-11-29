/**
 * Chart/Asset value (boards 383072 phone, 1017793 desktop): what the coin held now was worth day by day — the daily
 * close times today's amount, in the base currency at today's rate — as a line over a soft fill, «вложено» as a dashed
 * reference, the buys and sells as numbered marks on the line. In px; only the width follows the card.
 */
export const ASSET_CHART = { width: 520, left: 48, right: 10, top: 16, bottom: 24 } as const

/** The range switch: 1М · 3М · 1Г · Всё, in days of daily candles. */
export const ASSET_RANGES = ['month', 'quarter', 'year', 'all'] as const
export type AssetRange = (typeof ASSET_RANGES)[number]
const RANGE_DAYS: Record<Exclude<AssetRange, 'all'>, number> = { month: 31, quarter: 92, year: 366 }
/** Every daily candle the chart may need: «Всё» is as far back as one request reaches. */
export const CANDLE_LIMIT = 1000

export interface AssetPoint {
  /** RFC3339 of the day. */
  ts: string
  value: number
}

/**
 * The value of `quantity` at each close of the range, scaled so the last close is today's `priceBase` (the base
 * currency at today's rate: the candles are in dollars).
 */
export function assetSeries(
  candles: readonly CandlePoint[],
  range: AssetRange,
  quantity: number,
  priceBase: number,
): AssetPoint[] {
  const last = Number(candles.at(-1)?.close ?? 0)
  if (!last || !quantity || !priceBase) return []
  const scale = priceBase / last
  const shown = range === 'all' ? candles : candles.slice(-RANGE_DAYS[range])
  return shown.map((candle) => ({ ts: candle.ts, value: Number(candle.close) * scale * quantity }))
}

/** How the price moved over the last `days` closes, percent; `null` without enough of them. */
export function priceChange(candles: readonly CandlePoint[], days: number): number | null {
  const last = Number(candles.at(-1)?.close ?? 0)
  const before = Number(candles.at(-1 - days)?.close ?? 0)
  return last && before ? (last / before - 1) * 100 : null
}

/** A round step for about four ticks over the span: 25 000 for 100 000 … 200 000. */
export function niceStep(span: number): number {
  const raw = (span || 1) / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10
  return nice * power
}

export interface AssetGeometry {
  width: number
  line: string
  area: string
  axis: number
  ticks: { value: number; y: number }[]
  points: { x: number; y: number }[]
  /** The «вложено» line's height, when it is drawn. */
  reference: number | null
  /** Where the dates go under the axis: the first day of each month, or each week on «1М». */
  labels: { index: number; x: number }[]
}

/** The smallest gap between two date labels, px. */
const LABEL_GAP = 44

export function assetGeometry(
  points: readonly AssetPoint[],
  width: number,
  height: number,
  invested: number | null,
): AssetGeometry | null {
  if (points.length < 2) return null
  const { left, right, top, bottom } = ASSET_CHART
  const values = points.map((point) => point.value)
  if (invested !== null) values.push(invested)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const step = niceStep(high - low)
  const floor = Math.floor(low / step) * step
  const ceiling = Math.max(floor + step, Math.ceil(high / step) * step)
  const axis = height - bottom
  const yOf = (value: number) => top + ((ceiling - value) / (ceiling - floor)) * (axis - top)
  const last = points.length - 1
  const plot = width - left - right
  const xOf = (index: number) => left + (index / last) * plot
  const spots = points.map((point, index) => ({ x: xOf(index), y: yOf(point.value) }))
  const line = spots.map((spot, index) => `${index ? 'L' : 'M'}${spot.x.toFixed(1)},${spot.y.toFixed(1)}`).join('')
  const area = `${line}L${spots[last].x.toFixed(1)},${axis.toFixed(1)}L${spots[0].x.toFixed(1)},${axis.toFixed(1)}Z`
  const ticks: { value: number; y: number }[] = []
  for (let value = ceiling; value >= floor - step / 2; value -= step) ticks.push({ value, y: yOf(value) })
  return {
    width,
    line,
    area,
    axis,
    ticks,
    points: spots,
    reference: invested === null ? null : yOf(invested),
    labels: dateLabels(points, xOf),
  }
}

/** Month starts (a week apart over a month or less), thinned so no two are closer than `LABEL_GAP`. */
function dateLabels(points: readonly AssetPoint[], xOf: (index: number) => number): { index: number; x: number }[] {
  const weekly = points.length <= RANGE_DAYS.month
  const picked: { index: number; x: number }[] = []
  points.forEach((point, index) => {
    const starts = weekly ? index % 7 === 3 : index > 0 && point.ts.slice(0, 7) !== points[index - 1].ts.slice(0, 7)
    if (!starts) return
    const offset = xOf(index)
    if (!picked.length || offset - (picked.at(-1)?.x ?? 0) >= LABEL_GAP) picked.push({ index, x: offset })
  })
  return picked
}

/** The day under a pointer at `offset` px of a chart `width` px wide. */
export function assetPointAt(offset: number, count: number, width: number): number {
  const { left, right } = ASSET_CHART
  if (count <= 1) return 0
  const share = (offset - left) / (width - left - right)
  return Math.min(count - 1, Math.max(0, Math.round(share * (count - 1))))
}
