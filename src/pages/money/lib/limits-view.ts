import type { MonthLimits } from '@/widgets/budget-sheets'

/** «Свободно после лимитов» (board 528012): the month's income less the limits and the savings plan. */
export interface FreeAfterLimits {
  free: number
  income: number
  limits: number
  savings: number
}

/**
 * What is left of the month's income once the limits and the savings plan are taken: from the calendar's pool (income
 * booked or planned, the savings plan) and the monthly limits added up. `null` without a pool, without limits, or
 * when the limits are in another currency than the pool.
 */
export function freeAfterLimits(
  pool: CalendarPool | null | undefined,
  poolCurrency: string | null | undefined,
  limits: MonthLimits | null,
): FreeAfterLimits | null {
  if (!pool || !limits || !poolCurrency || poolCurrency.toLowerCase() !== limits.currency.toLowerCase()) return null
  const income = Number(pool.income)
  const savings = Number(pool.savings)
  return { free: income - limits.limit - savings, income, limits: limits.limit, savings }
}
