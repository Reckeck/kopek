import { currentMonth } from '@/shared/lib/period'

/**
 * The income the month's pool is built on, to show «пришло N из M» in the hero: the calendar pool's income when it is
 * in the overview's currency and bigger than what has come in. `null` without a pool, in another currency, or once
 * the month's income has caught up with the plan — then the plain figure says it all.
 */
export function plannedIncome(
  actual: string,
  currency: string,
  pool: CalendarPool | null | undefined,
  poolCurrency: string | null | undefined,
): string | null {
  if (!pool || !poolCurrency || poolCurrency.toLowerCase() !== currency.toLowerCase()) return null
  return Number(pool.income) > Number(actual) ? pool.income : null
}

/**
 * Whether the hero shows «Норма сбережений»: not while nothing is put aside in the running month — there the rate
 * only says "not spent yet" («97 %» on the 6th). A closed month shows it whatever it is.
 */
export function showsSavingsRate(month: string, putAside: string, now = currentMonth()): boolean {
  return month < now || Number(putAside) !== 0
}
