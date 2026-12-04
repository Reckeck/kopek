import { computed, type Ref } from 'vue'

import { useReport } from '@/entities/report'

import { readingsMatch } from '../lib/basis-same'
import { cashflowFigures, monthFilter } from '../lib/past-month'

/**
 * True when, in the shown month, «По периоду» and «По дате денег» give the same income and spending, so the switch
 * has nothing to show; null until both readings of the month have landed (a figure kept from the previous month does
 * not count). Both cash-flow reports are cached, so a flip of the switch reads from the cache.
 */
export function useBasisSame(month: Ref<string>) {
  const read = (basis: 'period' | 'money_date') =>
    useReport('cashflow', () => ({ ...monthFilter(month.value, null), basis }))
  const byPeriod = read('period')
  const byMoneyDate = read('money_date')
  const figures = (query: typeof byPeriod) => {
    const data = query.data.value
    return query.isPlaceholderData.value || !data || !('cashflow' in data) ? null : cashflowFigures(data.cashflow)
  }
  return computed(() => readingsMatch(figures(byPeriod), figures(byMoneyDate)))
}
