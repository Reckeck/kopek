import { type Ref, computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { groupByDay } from '@/entities/transaction'
import { call } from '@/shared/api/ipc'
import { useTxContext } from '@/shared/lib/tx-context'

/**
 * «всего 38 420 ₽» of a result (board 437954): the net of every operation the filter keeps, not only
 * the loaded page, in the base currency the day totals use. Asked only while the list is a result.
 */
export function useResultSum(filter: Ref<TxFilter>, active: () => boolean, fxPerUsd: () => string | undefined) {
  const context = useTxContext()
  const all = useQuery({
    queryKey: computed(() => ['transactions', 'result', filter.value]),
    queryFn: () => call<Transaction[]>('list_transactions', { filter: filter.value }),
    enabled: computed(active),
    placeholderData: (previous) => previous,
  })
  return computed(() => {
    const rate = fxPerUsd()
    if (!rate || !all.data.value) return null
    return groupByDay(all.data.value, Number(rate), context.rootOf).reduce((sum, day) => sum + day.totalBase, 0)
  })
}
