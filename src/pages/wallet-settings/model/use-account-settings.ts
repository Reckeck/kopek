import { computed, type Ref } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** The account the settings edit, with its sub-accounts and operation count (same cache entry as its page). */
export function useAccountSettings(id: Ref<string>) {
  return useQuery({
    queryKey: computed(() => ['store', id.value, true]),
    queryFn: () => call<StoreOverview>('get_store_overview', { storeId: id.value, includeChildren: true }),
    placeholderData: keepPreviousData,
  })
}
