/**
 * Chart/Selection by month (board 409005, 318 × 190 on a phone): 62 px over the plot for the readout, a
 * 56 px column of value labels, 22 px of month labels under the zero line. Only the width and the
 * height follow the card.
 */
export const RESULT_CHART = { top: 62, bottom: 22, left: 56, right: 2, phone: 190, desktop: 240 } as const

/** A bar takes this share of its slot (16.9 of 22.9 px on the phone board), 24 px at most (the computer's). */
const BAR_SHARE = 0.74
const BAR_MAX = 24

export interface ResultBar {
  x: number
  y: number
  width: number
  height: number
  /** The bar's middle, where its month label and the readout sit. */
  center: number
}

export interface ResultChartGeometry {
  /** From zero up: the value and its y. */
  ticks: { value: number; y: number }[]
  bars: ResultBar[]
  /** The «в среднем» line, when there is something to average. */
  average: number | null
  plotLeft: number
  plotRight: number
}

/** A round step for about three intervals: 2 000 for a top of 5 200. */
export function niceStep(top: number): number {
  const raw = top / 3
  const power = 10 ** Math.floor(Math.log10(raw || 1))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10
  return nice * power
}

/** Bars of `values` (sizes, not signs) over a zero line, with the mean of them as a dashed line. */
export function resultChartGeometry(
  values: number[],
  width: number,
  height: number,
  average: number,
): ResultChartGeometry {
  const plotLeft = RESULT_CHART.left
  const plotRight = Math.max(plotLeft + 1, width - RESULT_CHART.right)
  const zero = height - RESULT_CHART.bottom
  const step = niceStep(Math.max(...values, average, 1))
  const top = Math.max(Math.ceil(Math.max(...values, average, 1) / step), 1) * step
  const toY = (value: number) => zero - (value / top) * (zero - RESULT_CHART.top)
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, index) => ({
    value: index * step,
    y: toY(index * step),
  }))
  const slot = (plotRight - plotLeft) / Math.max(values.length, 1)
  const barWidth = Math.min(slot * BAR_SHARE, BAR_MAX)
  const bars = values.map((value, index) => {
    const center = plotLeft + slot * (index + 0.5)
    // A month a refund took under zero has no bar; its figure is in the readout.
    const peak = toY(Math.max(0, value))
    return { x: center - barWidth / 2, y: peak, width: barWidth, height: zero - peak, center }
  })
  return { ticks, bars, average: average > 0 ? toY(average) : null, plotLeft, plotRight }
}
