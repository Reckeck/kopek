import type { MonthFigures } from './past-month'

/**
 * Whether the two readings (B12) give the month the same figures: the income and the spending are what the basis moves
 * (the saved sum follows from them). Null while either reading has not landed, so nothing is claimed early.
 */
export function readingsMatch(
  byPeriod: MonthFigures | null | undefined,
  byMoneyDate: MonthFigures | null | undefined,
): boolean | null {
  if (!byPeriod || !byMoneyDate) return null
  return byPeriod.income === byMoneyDate.income && byPeriod.spent === byMoneyDate.spent
}
