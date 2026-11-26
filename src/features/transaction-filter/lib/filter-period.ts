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
