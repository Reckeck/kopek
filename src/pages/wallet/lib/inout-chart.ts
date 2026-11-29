/** Chart/In and out of the statement (board 442759), in px: a 52 px label column, the month names under the axis. */
export const INOUT_CHART = {
  width: 520,
  height: 200,
  left: 52,
  right: 8,
  top: 56,
  bottom: 22,
  bar: 24,
  pair: 2,
} as const

export interface InOutBar {
  key: string
  /** Centre of the month's pair of bars. */
  x: number
  inflow: { x: number; y: number; height: number }
  outflow: { x: number; y: number; height: number }
}

export interface InOutGeometry {
  width: number
  zero: number
  ticks: { value: number; y: number }[]
  bars: InOutBar[]
  /** How wide a month's slot is, for the pointer. */
  slot: number
  /** How wide each bar of a pair is. */
  barWidth: number
}

function niceStep(top: number): number {
  const raw = top / 4
  const power = 10 ** Math.floor(Math.log10(raw || 1))
  const scaled = raw / power
  const nice = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10
  return nice * power
}

/** A pair of bars per month — inflow and outflow — over round ticks from zero. */
export function inOutGeometry(rows: readonly StoreMonthRow[], width: number = INOUT_CHART.width): InOutGeometry {
  const { left, right, top, bottom, height, pair } = INOUT_CHART
  const values = rows.flatMap((row) => [Math.abs(Number(row.inflow)), Math.abs(Number(row.outflow))])
  const step = niceStep(Math.max(...values, 1))
  const ceiling = Math.max(step, Math.ceil(Math.max(...values, 1) / step) * step)
  const zero = height - bottom
  const yOf = (value: number) => top + ((ceiling - value) / ceiling) * (zero - top)
  const slot = (width - left - right) / Math.max(rows.length, 1)
  const bar = Math.min(INOUT_CHART.bar, (slot - pair - 12) / 2)
  const ticks: { value: number; y: number }[] = []
  for (let value = ceiling; value >= 0; value -= step) ticks.push({ value, y: yOf(value) })
  const bars = rows.map((row, index) => {
    const centre = left + slot * index + slot / 2
    const column = (value: number, left: number) => ({ x: left, y: yOf(value), height: zero - yOf(value) })
    return {
      key: row.month,
      x: centre,
      inflow: column(Math.abs(Number(row.inflow)), centre - pair / 2 - bar),
      outflow: column(Math.abs(Number(row.outflow)), centre + pair / 2),
    }
  })
  return { width, zero, ticks, bars, slot, barWidth: bar }
}

/** The month under a pointer `offset` px from the chart's left edge, or null off the plot. */
export function inOutMonthAt(offset: number, count: number, slot: number): number | null {
  const index = Math.floor((offset - INOUT_CHART.left) / slot)
  return index >= 0 && index < count ? index : null
}
