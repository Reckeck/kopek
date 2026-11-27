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

/** The month's category and wallet limits added up, with what they have spent, in their one currency. */
export interface MonthLimits {
  limit: number
  spent: number
  currency: string
}

/**
 * «из 86 000 ₽ лимитов» and the fill of the summary bar: the monthly category and wallet limits added up (the overall
 * limit is not a category) with their spending. Limits keep their own currency, so with several currencies there is no
 * one sum: null, as with no limits at all.
 */
export function monthLimits(statuses: readonly BudgetStatus[]): MonthLimits | null {
  const monthly = statuses.filter(
    (status) => status.budget.active && status.budget.period === 'month' && status.budget.target !== 'total',
  )
  const currency = monthly[0]?.budget.currency
  if (!currency || monthly.some((status) => status.budget.currency !== currency)) return null
  return {
    limit: monthly.reduce((sum, status) => sum + Number(status.budget.limit), 0),
    spent: monthly.reduce((sum, status) => sum + Number(status.spent), 0),
    currency,
  }
}

/** The planned items of the month still ahead: «Ещё в ноябре», from today to the month's last day. */
export function restOfMonth(items: readonly UpcomingItem[], today: string): UpcomingItem[] {
  const month = today.slice(0, 7)
  return items.filter((item) => item.date >= today && item.date.startsWith(month))
}

/**
 * A row of the month's «Категории» (boards 439638, 439319): a limit in force on a category or a wallet. The overall
 * limit is not a category (as in «из 86 000 ₽ лимитов»), and a paused one has no pace to keep.
 */
export function isMonthCategory(budget: Pick<Budget, 'active' | 'target'>): boolean {
  return budget.active && budget.target !== 'total'
}

/**
 * The ids of the automations that move money between own wallets: in «Ещё в ноябре» (board 439638) such a row gets the
 * repeat mark and a plain sum, like «Перевод на Bybit».
 */
export function ownTransferIds(mine: readonly Pick<MineItem, 'id' | 'from_store' | 'to_store'>[]): Set<string> {
  return new Set(mine.filter((item) => item.from_store && item.to_store).map((item) => item.id))
}

/** How «Ещё в ноябре» draws a planned item: an own transfer plain, money in green with a plus, money out with a minus. */
export function upcomingFlow(
  item: Pick<UpcomingItem, 'kind' | 'source_id' | 'amount'>,
  transfers: ReadonlySet<string>,
) {
  if (item.kind === 'automation' && transfers.has(item.source_id)) return undefined
  return Number(item.amount) > 0 ? 'income' : 'expense'
}
