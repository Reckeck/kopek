import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, type MaybeRefOrGetter, toValue } from 'vue'

import { call } from '@/shared/api/ipc'

/**
 * A property's value story (`property_valuations`, the cache «Новая оценка» refreshes): the purchase recorded as an
 * operation (Q94), if any, and the valuations, newest first.
 */
export function usePropertyValues(storeId: MaybeRefOrGetter<string>, enabled: MaybeRefOrGetter<boolean> = true) {
  const values = useQuery({
    queryKey: computed(() => ['store', toValue(storeId), 'property-values']),
    queryFn: () => call<PropertyValue[]>('property_valuations', { storeId: toValue(storeId) }),
    placeholderData: keepPreviousData,
    enabled: computed(() => toValue(enabled)),
  })
  const bought = computed(() => values.data.value?.find((row) => row.purchase?.tx_id)?.purchase ?? null)
  const valued = computed(() => values.data.value?.[0] ?? null)
  const history = computed(() =>
    [...(valued.value?.valuations ?? [])].sort((left, right) => right.date.localeCompare(left.date)),
  )
  return { values, bought, valued, history }
}
