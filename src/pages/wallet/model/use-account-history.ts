import { computed, type Ref, ref } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { accountTxFilter } from '@/shared/lib/tx-filter'
import { useChartRange } from '@/shared/lib/use-chart-span'

import { BALANCE_RANGES, dailyBalances, fillDays } from '../lib/balance-chart'

/** Most operations of one month the summary reads (the core's page limit). */
const MONTH_TX_LIMIT = 500

/** `YYYY-MM-DD` of a local date. */
export function localDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/**
 * «Account — balance history» (board 442549): the account's balance by every day up to its `current` sum, the operations of the current
 * month for its summary and the chart's range (a preset or «Период…»), kept in the URL (`?range=`) so it survives Back. With
 * a `currency` (the account's own, Q72) the core values the series in it instead of the base currency.
 */
export function useAccountHistory(
  id: Ref<string>,
  current: Ref<number>,
  currency: Ref<string | null> = ref(null),
  isProperty: Ref<boolean> = ref(false),
) {
  const today = localDay(new Date())
  const monthStart = `${today.slice(0, 8)}01`

  const history = useQuery({
    queryKey: computed(() => ['store-history', id.value, currency.value]),
    queryFn: () => call<HistoryPoint[]>('get_store_history', { storeId: id.value, baseCurrency: currency.value }),
    placeholderData: keepPreviousData,
  })
  const monthTxs = useQuery({
    queryKey: computed(() => ['transactions', 'account-month', id.value, monthStart, isProperty.value]),
    queryFn: () =>
      call<TxPage>('list_transactions_page', {
        filter: { ...accountTxFilter(id.value, isProperty.value), from: monthStart, to: today },
        offset: 0,
        limit: MONTH_TX_LIMIT,
      }),
    placeholderData: keepPreviousData,
  })
  const days = computed(() => fillDays(dailyBalances(history.data.value ?? []), today, current.value))
  const range = useChartRange(BALANCE_RANGES, 'month')
  return { history, monthTxs, days, range, today }
}
