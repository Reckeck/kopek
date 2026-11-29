import { activeFilterCount, emptyTxFilter } from '@/shared/lib/tx-filter'

import { filterMonths, isDayPeriod } from './filter-period'

/**
 * The list is a result (boards 437954, 409005) once something beyond the month and the wallet
 * narrows it: a search, or anything the «Фильтр» dialog sets. Then the row shows the conditions as
 * chips that take themselves off, and the list one count and one sum instead of day headers.
 */
export function isFilterResult(filter: TxFilter): boolean {
  if (filter.text?.trim()) return true
  const { text: _text, scope: _scope, from: _from, to: _to, ...rest } = filter
  return activeFilterCount({ ...emptyTxFilter(), ...rest }) > 0
}

/** What «за …» of the result's count says: a whole year, one month, every day, or some range. */
export type ResultPeriod =
  | { kind: 'year'; year: string }
  | { kind: 'month'; month: string }
  | { kind: 'all' }
  | { kind: 'range' }

export function resultPeriod(filter: Pick<TxFilter, 'from' | 'to'>, now = new Date()): ResultPeriod {
  if (!filter.from && !filter.to) return { kind: 'all' }
  if (isDayPeriod(filter)) return { kind: 'range' }
  const { from, to } = filterMonths(filter, now)
  if (from === to) return { kind: 'month', month: from }
  const year = from.slice(0, 4)
  if (
    from === `${year}-01` &&
    (to === `${year}-12` || (to.slice(0, 4) === year && year === String(now.getFullYear())))
  ) {
    return { kind: 'year', year }
  }
  return { kind: 'range' }
}
