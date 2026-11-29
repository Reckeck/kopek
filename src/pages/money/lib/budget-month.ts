import { MIN_DATE_YEAR } from '@/shared/lib/limits'
import { currentMonth, shiftMonth } from '@/shared/lib/period'

/** The earliest month the Budget can open: the first month dates are allowed in. */
export const FIRST_MONTH = `${MIN_DATE_YEAR}-01`

const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/

/**
 * The month a Budget address asks for (`?month=YYYY-MM`): a well-formed month from `FIRST_MONTH` up to the running
 * one; anything else, a future month included, is the running month (`now`).
 */
export function monthFromQuery(raw: unknown, now = currentMonth()): string {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (typeof value !== 'string' || !MONTH_KEY.test(value)) return now
  return value >= FIRST_MONTH && value <= now ? value : now
}

/** The query part that addresses `month`: nothing for the running month, so its address stays the bare `/money`. */
export function monthQuery(month: string, now = currentMonth()): { month?: string } {
  return month === now ? {} : { month }
}

/** The month `by` months from `month`, or null past the running month or before `FIRST_MONTH` (the arrow is off). */
export function stepMonth(month: string, by: number, now = currentMonth()): string | null {
  const next = shiftMonth(month, by)
  return next > now || next < FIRST_MONTH ? null : next
}
