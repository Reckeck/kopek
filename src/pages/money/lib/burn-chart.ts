import type { PaceDay } from './pace-chart'

export interface BurnChart {
  /** What the everyday pool held on the 1st. */
  pool: number
  /** Every day of the month: what is left after it; the days after today are the forecast. */
  days: PaceDay[]
}

/**
 * The hero's burn-down from the overview: the lived days are `burn`, the days ahead run in a straight line from the
 * last lived day to the forecast at the month's end. The pool is what an even pace leaves today, scaled back to the 1st;
 * a month without income to plan from has none, and so no chart.
 */
export function burnChart(overview: BudgetOverview): BurnChart | null {
  const { hero, burn, days } = overview
  const total = days.length
  const lived = burn.length
  if (!total || !lived || hero.plan_left_today === null || hero.forecast_end === null) return null
  const ahead = total - lived
  const pool = ahead > 0 ? (Number(hero.plan_left_today) * total) / ahead : Number(burn[0].left)
  const last = Number(burn[lived - 1].left)
  const end = Number(hero.forecast_end)
  const month = overview.month
  const date = (day: number) => `${month}-${String(day).padStart(2, '0')}`
  const series: PaceDay[] = Array.from({ length: total }, (_unused, index) => {
    const day = index + 1
    if (day <= lived) return { date: date(day), left: Number(burn[index].left), forecast: false }
    return { date: date(day), left: last + ((end - last) * (day - lived)) / ahead, forecast: true }
  })
  return { pool, days: series }
}
