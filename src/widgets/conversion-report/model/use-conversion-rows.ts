import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { shiftDay } from '@/shared/lib/period'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { txId } from '@/shared/lib/transactions'

/**
 * The payments the report names, as the operation rows draw them: the journal's payments of the period (a day wider on
 * both sides, the report and the journal may cut a day in two zones) of the chosen account, by id.
 */
export function useConversionRows(
  first: MaybeRefOrGetter<string>,
  last: MaybeRefOrGetter<string>,
  store: MaybeRefOrGetter<string>,
) {
  const query = useQuery({
    queryKey: computed(() => ['transactions', 'conversion', toValue(first), toValue(last), toValue(store)]),
    placeholderData: keepPreviousData,
    queryFn: () =>
      call<Transaction[]>('list_transactions', {
        filter: emptyTxFilter({
          kinds: ['payment'],
          from: shiftDay(toValue(first), -1),
          to: shiftDay(toValue(last), 1),
          scope: { store_ids: toValue(store) ? [toValue(store)] : [], include_children: true },
        }),
      }),
  })
  const byId = computed(() => new Map((query.data.value ?? []).map((tx) => [txId(tx), tx])))
  return { query, byId }
}
