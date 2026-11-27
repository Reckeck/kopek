import { type CalendarCell, heatLevel } from '@/shared/ui/month-calendar'

export { shortSum } from '@/shared/ui/month-calendar'

/**
 * What is planned on each day ahead of `today` (board 375046: a future cell shows its regular payments at once):
 * the signed sum of the month's upcoming items with an amount, by local date; days with nothing planned are absent.
 */
export function plannedByDay(items: readonly UpcomingItem[], today: string): Map<string, number> {
  const sums = new Map<string, number>()
  for (const item of items) {
    if (item.amount === null || item.date <= today) continue
    sums.set(item.date, (sums.get(item.date) ?? 0) + Number(item.amount))
  }
  return sums
}

/** What a cell's figure counts (owner, 27.11): what the day spent, its net (income − spent), or its operations. */
export type CalendarMetric = 'spent' | 'net' | 'count'
export const CALENDAR_METRICS: readonly CalendarMetric[] = ['spent', 'net', 'count']

/** `?metric=` back to a metric; anything else is «траты». */
export function metricOf(raw: unknown): CalendarMetric {
  const value = Array.isArray(raw) ? raw[0] : raw
  return CALENDAR_METRICS.includes(value as CalendarMetric) ? (value as CalendarMetric) : 'spent'
}

function figureOf(day: CalendarDay, metric: CalendarMetric): number | null {
  const value =
    metric === 'count' ? day.tx_count : metric === 'net' ? Number(day.income) - Number(day.spent) : -Number(day.spent)
  return value === 0 ? null : value
}

/**
 * The month's days as calendar cells: a past day (and today) shows the metric, is filled by its everyday spending
 * against the day's allowance (by its share of the month's biggest day without one), marked when money came in or the
 * allowance was overspent; a day ahead shows what is planned on it (muted) and a dot for a payment or a reminder.
 */
export function spendingCells(
  month: CalendarMonth,
  metric: CalendarMetric,
  today: string,
): Record<string, CalendarCell> {
  const allowance = month.allowance === null ? null : Number(month.allowance)
  const max = Math.max(0, ...month.days.filter((day) => day.date <= today).map((day) => Number(day.spent)))
  const planned = plannedByDay(month.upcoming, today)
  const marked = new Set(month.upcoming.filter((item) => item.date > today).map((item) => item.date))
  const cells: Record<string, CalendarCell> = {}
  for (const day of month.days) {
    if (day.date > today) {
      const sum = metric === 'count' ? null : (planned.get(day.date) ?? null)
      cells[day.date] = { value: sum, planned: true, marked: marked.has(day.date) }
      continue
    }
    const spent = allowance === null ? Number(day.spent) : Number(day.daily)
    cells[day.date] = {
      value: figureOf(day, metric),
      heat: heatLevel(spent, allowance, max),
      over: allowance !== null && spent > allowance,
      income: Number(day.income) > 0,
    }
  }
  return cells
}
