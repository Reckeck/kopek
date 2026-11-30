import { monthEndDay } from '@/shared/lib/chart-span'
import { formatDateRange } from '@/shared/lib/date-range'
import { type MonthRange, presetOf, presetRange } from '@/shared/lib/period'

/** The filter's days read as their months; no period at all is «All time». */
export function filterMonths(filter: Pick<TxFilter, 'from' | 'to'>, now = new Date()): MonthRange {
  const all = presetRange('all', now)
  return { from: filter.from?.slice(0, 7) ?? all.from, to: filter.to?.slice(0, 7) ?? all.to }
}

/** Months back to days: the first of the first month to the last of the last; «All time» clears both ends. */
export function monthsFilter(range: MonthRange, now = new Date()): Pick<TxFilter, 'from' | 'to'> {
  if (presetOf(range, now) === 'all') return { from: null, to: null }
  const [year, month] = range.to.split('-').map(Number)
  const lastDay = new Date(year, month, 0).getDate()
  return { from: `${range.from}-01`, to: `${range.to}-${String(lastDay).padStart(2, '0')}` }
}

/**
 * A period of days, not of whole months (a chart's «Операции за период» sets one: `?from=2026-03-12&to=2026-06-04`).
 * The month chips and the month picker cannot show it, so it reads as its days.
 */
export function isDayPeriod(filter: Pick<TxFilter, 'from' | 'to'>): boolean {
  if (filter.from && !filter.from.endsWith('-01')) return true
  return Boolean(filter.to && filter.to !== monthEndDay(filter.to.slice(0, 7)))
}

/** «12 мар – 4 июн» of a period of days; empty for whole months. */
export function dayPeriodLabel(filter: Pick<TxFilter, 'from' | 'to'>, locale: string): string {
  if (!isDayPeriod(filter) || !filter.from) return ''
  return formatDateRange({ start: filter.from, end: filter.to }, locale)
}

/** «За период» (`TxFilter.period`, spec redesign-b): its months, or `null` when the filter has none. */
export function forPeriodMonths(filter: Pick<TxFilter, 'period'>): MonthRange | null {
  const span = filter.period
  return span ? { from: span.from.slice(0, 7), to: span.to.slice(0, 7) } : null
}

/** Months back to the period span the core takes (`{ from, to }` days); «All time» drops it. */
export function forPeriodFilter(range: MonthRange, now = new Date()): PeriodFilter | null {
  const days = monthsFilter(range, now)
  return days.from && days.to ? { from: days.from, to: days.to } : null
}
