import { computed, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { storeTxFilter } from '@/shared/lib/tx-filter'

import { BALANCE_RANGES, type BalanceRange, dailyBalances, fillDays } from '../lib/balance-chart'

/** Most operations of one month the summary reads (the core's page limit). */
const MONTH_TX_LIMIT = 500

/** `YYYY-MM-DD` of a local date. */
export function localDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/**
 * «Account — balance history» (board 442549): the account's balance by every day up to its `current` sum, the operations of the current
 * month for its summary and the chart's range, kept in the URL (`?range=`) so it survives Back.
 */
export function useAccountHistory(id: Ref<string>, current: Ref<number>) {
  const route = useRoute()
  const router = useRouter()
  const today = localDay(new Date())
  const monthStart = `${today.slice(0, 8)}01`

  const history = useQuery({
    queryKey: computed(() => ['store-history', id.value]),
    queryFn: () => call<HistoryPoint[]>('get_store_history', { storeId: id.value }),
    placeholderData: keepPreviousData,
  })
  const monthTxs = useQuery({
    queryKey: computed(() => ['transactions', 'account-month', id.value, monthStart]),
    queryFn: () =>
      call<TxPage>('list_transactions_page', {
        filter: { ...storeTxFilter(id.value), from: monthStart, to: today },
        offset: 0,
        limit: MONTH_TX_LIMIT,
      }),
    placeholderData: keepPreviousData,
  })
  const days = computed(() => fillDays(dailyBalances(history.data.value ?? []), today, current.value))
  const range = computed<BalanceRange>({
    get: () => {
      const value = String(route.query.range ?? '')
      return (BALANCE_RANGES as readonly string[]).includes(value) ? (value as BalanceRange) : 'month'
    },
    set: (value) => void router.replace({ query: { ...route.query, range: value === 'month' ? undefined : value } }),
  })
  return { history, monthTxs, days, range, today }
}
