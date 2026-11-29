import { MAX_DATE_YEAR, MIN_DATE_YEAR } from '@/shared/lib/limits'
import type { MonthRange } from '@/shared/lib/period'

/** The months any grid may show: the years the dates allow. */
export const MONTH_GRID_BOUNDS = { min: `${MIN_DATE_YEAR}-01`, max: `${MAX_DATE_YEAR}-12` } as const

/** The months from one end to the other, in order. */
export function spanOfMonths(one: string, other: string): MonthRange {
  return one <= other ? { from: one, to: other } : { from: other, to: one }
}

/**
 * The look of a month in the grid: the ends of the pick filled with ink, the months between tinted, the running month
 * outlined (inside, so marking it moves nothing).
 */
export function monthTone(key: string, picked: MonthRange, now: string): string {
  if (key === picked.from || key === picked.to)
    return 'bg-primary font-medium text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground'
  if (key > picked.from && key < picked.to) return 'bg-primary/10 hover:bg-primary/15'
  return key === now ? 'ring-1 ring-strong ring-inset' : ''
}
