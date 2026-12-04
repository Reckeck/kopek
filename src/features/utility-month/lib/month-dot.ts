import type { MonthStatus } from './month-calc'

/** The dot of a month's state, on the sheet's chips and on the home page's strip: one colour per state. */
export const MONTH_DOT: Record<MonthStatus, string> = {
  paid: 'bg-success',
  partly: 'bg-warning',
  none: 'bg-muted-foreground/40',
}
