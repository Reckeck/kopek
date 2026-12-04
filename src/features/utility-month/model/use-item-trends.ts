import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQueries } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** The trend of every item of a month's bill by its id: its readings and, per month, the payments that settled it. */
export function useItemTrends(itemIds: MaybeRefOrGetter<string[]>, enabled: MaybeRefOrGetter<boolean> = true) {
  const queries = useQueries({
    queries: computed(() =>
      toValue(itemIds).map((itemId) => ({
        queryKey: ['utility-trend', itemId],
        queryFn: () => call<UtilityTrend>('get_meter_trend', { itemId }),
        enabled: toValue(enabled),
        placeholderData: keepPreviousData,
      })),
    ),
  })
  return computed(() => new Map(toValue(itemIds).map((itemId, index) => [itemId, queries.value[index]?.data])))
}
