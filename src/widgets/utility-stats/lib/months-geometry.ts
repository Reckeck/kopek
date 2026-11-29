import { gridStep, type MonthBar } from './utility-months'

/** The plot's margins: the y labels on the left, the month names under it. */
export const MONTHS_CHART = { left: 34, right: 0, top: 8, bottom: 22 } as const

export interface MonthsGeometry {
  width: number
  zero: number
  slot: number
  ticks: { value: number; y: number }[]
  bars: { x: number; center: number; y: number; band: number | null; width: number; bandWidth: number }[]
  average: number | null
}

/** Where every bar, band, tick and the average line sit in a `width` × `height` box. */
export function monthsGeometry(
  bars: MonthBar[],
  average: number | null,
  width: number,
  height: number,
): MonthsGeometry {
  const peak = Math.max(...bars.map((bar) => Math.max(bar.total, bar.yearAgo ?? 0)), average ?? 0, 1)
  const step = gridStep(peak)
  const top = Math.ceil(peak / step) * step
  const zero = height - MONTHS_CHART.bottom
  const span = zero - MONTHS_CHART.top
  const yOf = (value: number) => zero - (value / top) * span
  const slot = (width - MONTHS_CHART.left - MONTHS_CHART.right) / Math.max(bars.length, 1)
  const barWidth = Math.min(28, slot * 0.72)
  const bandWidth = Math.min(32, slot * 0.84)
  return {
    width,
    zero,
    slot,
    ticks: Array.from({ length: Math.round(top / step) + 1 }, (_unused, index) => ({
      value: index * step,
      y: yOf(index * step),
    })),
    bars: bars.map((bar, index) => {
      const center = MONTHS_CHART.left + slot * (index + 0.5)
      return {
        x: center - barWidth / 2,
        center,
        y: yOf(bar.total),
        band: bar.yearAgo === null ? null : yOf(bar.yearAgo),
        width: barWidth,
        bandWidth,
      }
    }),
    average: average === null ? null : yOf(average),
  }
}
