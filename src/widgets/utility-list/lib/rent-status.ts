import { lastDayOf } from '@/features/utility-month'

import type { RowStatus } from './month-rows'

/** The day the rent of `period` is due: its due day in that month (paid ahead), kept inside a short month. */
export function rentDueDate(period: string, dueDay: number): string {
  return `${period}-${String(Math.min(dueDay, lastDayOf(period))).padStart(2, '0')}`
}

/** A rent line still to pay once its day of `period` has passed; `today` is `YYYY-MM-DD`. */
export function rentOverdue(kind: RowStatus['kind'], period: string, dueDay: number, today: string): boolean {
  return kind === 'due' && today > rentDueDate(period, dueDay)
}
