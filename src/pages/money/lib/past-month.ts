import { shiftMonth } from '@/shared/lib/period'

import { isMonthCategory, type MonthLimits } from '@/widgets/budget-sheets'

/**
 * A closed month of the Budget from history: the limits in force today against what that month spent (the categories
 * and cash-flow reports for the one month), and the month's income, spending and savings.
 */

/** The three figures of a month: income, spending (mandatory and everyday) and what is left of the income. */
export interface MonthFigures {
  income: number
  spent: number
  saved: number
  currency: string
}

/** One report a closed month needs: `id` names it among the others. */
export interface PastRequest {
  id: string
  kind: 'categories' | 'cashflow'
  filter: ReportFilter
}

const EVERYTHING: StoreScope = { store_ids: [], include_children: true }

/** A report filter for the one month, everything or one scope, in `currency` (null: the budget currency). */
export function monthFilter(month: string, currency: string | null, scope: StoreScope = EVERYTHING): ReportFilter {
  return { scope, from: month, to: month, year: null, currency, real_terms: false }
}

/** The month's figures from its cash-flow report: spending is mandatory plus everyday, savings the income less it. */
export function cashflowFigures(report: CashflowReport | null | undefined): MonthFigures | null {
  if (!report) return null
  const total = report.total
  return {
    income: Number(total.income),
    spent: Number(total.fixed) + Number(total.daily),
    saved: Number(total.net),
    currency: report.meta.currency,
  }
}

/** The running month's figures from the backend's month pace. */
export function paceFigures(pace: MonthPace | null | undefined): MonthFigures | null {
  if (!pace) return null
  return {
    income: Number(pace.income.value),
    spent: Number(pace.spent.value),
    saved: Number(pace.saved.value),
    currency: pace.currency,
  }
}

/** What a category spent in a categories report: its mandatory and everyday rows (a limit counts only those). */
export function categorySpent(report: CategoriesReport, key: string): number {
  return report.groups
    .filter((block) => block.group === 'fixed' || block.group === 'daily')
    .flatMap((block) => block.rows)
    .filter((row) => row.key === key)
    .reduce((sum, row) => sum + Number(row.total), 0)
}

/**
 * The limits a closed month shows: the monthly category and wallet limits in force today. A day or a week limit has
 * no month to be measured against, the overall limit is not a category (as on the running month).
 */
export function pastMonthBudgets(budgets: readonly Budget[]): Budget[] {
  return budgets.filter((budget) => isMonthCategory(budget) && budget.period === 'month')
}

/**
 * The reports a closed month asks for: one categories report per limit currency (the category limits read it), one
 * cash-flow report per wallet limit, over that wallet in the limit's currency.
 */
export function pastRequests(budgets: readonly Budget[], month: string): PastRequest[] {
  const shown = pastMonthBudgets(budgets)
  const currencies = [
    ...new Set(shown.filter((budget) => categoryOf(budget) !== null).map((budget) => budget.currency)),
  ].sort()
  const categories = currencies.map(
    (currency): PastRequest => ({
      id: `categories:${currency}`,
      kind: 'categories',
      filter: monthFilter(month, currency),
    }),
  )
  const stores = shown.flatMap((budget): PastRequest[] => {
    const target = budget.target
    if (typeof target !== 'object' || !('store' in target)) return []
    return [{ id: `store:${budget.id}`, kind: 'cashflow', filter: monthFilter(month, budget.currency, target.store) }]
  })
  return [...categories, ...stores]
}

/** A limit's status for a closed month: what the month spent against today's limit. */
export function pastStatus(budget: Budget, spent: number, month: string): BudgetStatus {
  const limit = Number(budget.limit)
  return {
    budget,
    spent: String(spent),
    remaining: String(limit - spent),
    used: String(limit ? spent / limit : 0),
    period_start: `${month}-01`,
    period_end: `${shiftMonth(month, 1)}-01`,
    not_valued: false,
  }
}

/**
 * The statuses of a closed month by budget id, from the reports landed so far (`reports` by request id): a limit
 * whose report has not come yet has none.
 */
export function pastStatuses(
  budgets: readonly Budget[],
  month: string,
  reports: ReadonlyMap<string, AnalyticsReport | undefined>,
): Map<string, BudgetStatus> {
  const out = new Map<string, BudgetStatus>()
  for (const budget of pastMonthBudgets(budgets)) {
    const spent = spentOf(budget, reports)
    if (spent !== null) out.set(budget.id, pastStatus(budget, spent, month))
  }
  return out
}

function spentOf(budget: Budget, reports: ReadonlyMap<string, AnalyticsReport | undefined>): number | null {
  const category = categoryOf(budget)
  if (category !== null) {
    const report = reports.get(`categories:${budget.currency}`)
    return report && 'categories' in report ? categorySpent(report.categories, category) : null
  }
  const report = reports.get(`store:${budget.id}`)
  if (!report || !('cashflow' in report)) return null
  return Number(report.cashflow.total.fixed) + Number(report.cashflow.total.daily)
}

function categoryOf(budget: Budget): string | null {
  const target = budget.target
  return typeof target === 'object' && 'category' in target ? target.category : null
}

/** «Итог октября»: what the limits have left (`over` false) or went over by (`over` true), in their one currency. */
export interface MonthResult {
  amount: number
  over: boolean
  currency: string
}

/** The result of a closed month against its limits; null without one sum of them (no limits, several currencies). */
export function monthResult(limits: MonthLimits | null): MonthResult | null {
  if (!limits?.limit) return null
  const left = limits.limit - limits.spent
  return { amount: Math.abs(left), over: left < 0, currency: limits.currency }
}
