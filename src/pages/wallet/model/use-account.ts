import { computed, type Ref } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { accountTxFilter } from '@/shared/lib/tx-filter'

import { accountReading, propertyReading } from '../lib/account-reading'

/** How many operations the account page lists before «Все» (board 386151). */
export const ACCOUNT_RECENT_COUNT = 6
/** Months the statement's chart draws (board 442759: June to November). */
export const ACCOUNT_MONTHS = 6

/**
 * One account's page: its overview with the sub-accounts, its latest operations and its inflow and outflow by month —
 * in the account's own currency when it holds one (`reading`, Q72), so the months wait for the overview.
 */
export function useAccount(id: Ref<string>) {
  const overview = useQuery({
    queryKey: computed(() => ['store', id.value, true]),
    queryFn: () => call<StoreOverview>('get_store_overview', { storeId: id.value, includeChildren: true }),
    placeholderData: keepPreviousData,
  })
  const isProperty = computed(() => {
    const store = overview.data.value?.store
    return store?.kind === 'property' && !store.parent_id
  })
  // A property lists its bills and linked rent too, so the list waits to know the kind.
  const recent = useQuery({
    queryKey: computed(() => ['transactions', 'account-recent', id.value, isProperty.value]),
    queryFn: () =>
      call<TxPage>('list_transactions_page', {
        filter: accountTxFilter(id.value, isProperty.value),
        offset: 0,
        limit: ACCOUNT_RECENT_COUNT,
      }),
    enabled: computed(() => overview.data.value !== undefined),
    placeholderData: keepPreviousData,
  })
  const values = useQuery({
    queryKey: computed(() => ['store', id.value, 'property-values']),
    queryFn: () => call<PropertyValue[]>('property_valuations', { storeId: id.value }),
    enabled: isProperty,
    placeholderData: keepPreviousData,
  })
  // A property waits for its valuation; any other account reads from its overview alone.
  const reading = computed(() => {
    const data = overview.data.value
    if (!data || (isProperty.value && values.isPending.value)) return null
    return (isProperty.value && propertyReading(values.data.value ?? [], data)) || accountReading(data)
  })
  const monthsCurrency = computed(() => (reading.value?.native ? reading.value.currency : null))
  const months = useQuery({
    queryKey: computed(() => ['store-months', id.value, ACCOUNT_MONTHS, monthsCurrency.value]),
    queryFn: () =>
      call<StoreMonthRow[]>('get_store_months', {
        storeId: id.value,
        months: ACCOUNT_MONTHS,
        currency: monthsCurrency.value,
      }),
    enabled: computed(() => reading.value !== null),
    placeholderData: keepPreviousData,
  })
  return { overview, recent, months, reading, isProperty }
}
