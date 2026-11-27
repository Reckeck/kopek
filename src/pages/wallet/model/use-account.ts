import { computed, type Ref } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { storeTxFilter } from '@/shared/lib/tx-filter'

/** How many operations the account page lists before «Все» (board 386151). */
export const ACCOUNT_RECENT_COUNT = 6
/** Months the statement's chart draws (board 442759: June to November). */
export const ACCOUNT_MONTHS = 6

/** One account's page: its overview with the sub-accounts, its latest operations and its inflow and outflow by month. */
export function useAccount(id: Ref<string>) {
  const overview = useQuery({
    queryKey: computed(() => ['store', id.value, true]),
    queryFn: () => call<StoreOverview>('get_store_overview', { storeId: id.value, includeChildren: true }),
    placeholderData: keepPreviousData,
  })
  const recent = useQuery({
    queryKey: computed(() => ['transactions', 'account-recent', id.value]),
    queryFn: () =>
      call<TxPage>('list_transactions_page', {
        filter: storeTxFilter(id.value),
        offset: 0,
        limit: ACCOUNT_RECENT_COUNT,
      }),
    placeholderData: keepPreviousData,
  })
  const months = useQuery({
    queryKey: computed(() => ['store-months', id.value, ACCOUNT_MONTHS]),
    queryFn: () => call<StoreMonthRow[]>('get_store_months', { storeId: id.value, months: ACCOUNT_MONTHS }),
    placeholderData: keepPreviousData,
  })
  return { overview, recent, months }
}
