/** The Budget switch (boards 439638, 439865): the two screens the segmented control opens. */
export type BudgetScreen = 'month' | 'plan'

/** Which segment a Budget route lights: the landing and the month are «Месяц», the plan is «План». */
export function screenOf(routeName: string | null | undefined): BudgetScreen | null {
  if (routeName === 'money' || routeName === 'money-month') return 'month'
  if (routeName === 'money-plan') return 'plan'
  return null
}

/**
 * Where the even-pace tick sits on a limit's track, 0..100: the share of the period gone by `now`.
 * A period that has not started is 0, a finished one 100.
 */
export function evenPace(periodStart: string, periodEnd: string, now = Date.now()): number {
  const start = Date.parse(periodStart)
  const end = Date.parse(periodEnd)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0
  return Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100))
}

/**
 * The one pace tick of the Budget month, 0..100: the days gone (today counted) of the days in the month, the same on
 * the summary bar and on every category bar. `day`/`days` come from the backend's month pace; `today` (`YYYY-MM-DD`)
 * stands in while it loads.
 */
export function monthElapsed(today: string, day?: number, days?: number): number {
  if (day && days) return Math.min(100, Math.max(0, (day / days) * 100))
  const [year, month, date] = today.split('-').map(Number)
  if (!year || !month || !date) return 0
  return (date / new Date(year, month, 0).getDate()) * 100
}

/** «из 86 000 ₽ лимитов»: the monthly category and wallet limits added up (the overall limit is not a category). */
export function monthLimits(statuses: readonly BudgetStatus[]): number {
  return statuses
    .filter((status) => status.budget.active && status.budget.period === 'month' && status.budget.target !== 'total')
    .reduce((sum, status) => sum + Number(status.budget.limit), 0)
}

/** The planned items of the month still ahead: «Ещё в ноябре», from today to the month's last day. */
export function restOfMonth(items: readonly UpcomingItem[], today: string): UpcomingItem[] {
  const month = today.slice(0, 7)
  return items.filter((item) => item.date >= today && item.date.startsWith(month))
}
