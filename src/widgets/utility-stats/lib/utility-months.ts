import { shiftPeriod } from '@/shared/lib/utility-period'

/** One bill item's sums by `YYYY-MM`, already in the chart's currency. */
export interface ItemSeries {
  name: string
  byPeriod: Map<string, number>
}

/** A month of «По месяцам»: this year's bill, the same month a year ago, and the item that moved it most. */
export interface MonthBar {
  period: string
  total: number
  /** `null` when nothing was billed that month a year ago. */
  yearAgo: number | null
  /** Percent against a year ago; `null` without a year-ago month. */
  changePct: number | null
  /** The item whose sum changed most in the direction of the whole («отопление»). */
  cause: string | null
}

/** The `count` months up to `last`, oldest first. */
export const monthsUpTo = (last: string, count: number) =>
  Array.from({ length: count }, (_unused, index) => shiftPeriod(last, index - count + 1))

function sumAt(series: ItemSeries[], period: string) {
  return series.reduce((sum, item) => sum + (item.byPeriod.get(period) ?? 0), 0)
}

function causeOf(series: ItemSeries[], period: string, before: string, rising: boolean): string | null {
  let best: { name: string; delta: number } | null = null
  for (const item of series) {
    const delta = (item.byPeriod.get(period) ?? 0) - (item.byPeriod.get(before) ?? 0)
    const signed = rising ? delta : -delta
    if (signed > 0 && (!best || signed > best.delta)) best = { name: item.name, delta: signed }
  }
  return best?.name ?? null
}

export function monthBars(series: ItemSeries[], periods: string[]): MonthBar[] {
  return periods.map((period) => {
    const total = sumAt(series, period)
    const before = shiftPeriod(period, -12)
    const past = sumAt(series, before)
    const yearAgo = past > 0 ? past : null
    const changePct = yearAgo && total > 0 ? ((total - yearAgo) / yearAgo) * 100 : null
    const cause = changePct === null || changePct === 0 ? null : causeOf(series, period, before, changePct > 0)
    return { period, total, yearAgo, changePct, cause }
  })
}

/** The average of the months that had a bill; `null` with none. */
export function averageOf(bars: MonthBar[]): number | null {
  const billed = bars.map((bar) => bar.total).filter((value) => value > 0)
  return billed.length ? billed.reduce((sum, value) => sum + value, 0) / billed.length : null
}

/** A round step for three or four grid lines over `max` («3 тыс» for 9 400). */
export function gridStep(max: number): number {
  if (max <= 0) return 1
  const raw = max / 3
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 3, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= raw) ?? raw
  return step
}
