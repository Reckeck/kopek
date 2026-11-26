import { computed, type Ref } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** How many automations name the account (its entity card's `automations` group); 0 when none. */
export function useAccountAutomations(storeId: Ref<string>) {
  const card = useQuery({
    queryKey: computed(() => ['entity-card', 'store', storeId.value]),
    queryFn: () => call<EntityCard>('get_entity_card', { target: { kind: 'store', id: storeId.value } }),
    enabled: computed(() => Boolean(storeId.value)),
    placeholderData: keepPreviousData,
  })
  return computed(() => card.data.value?.groups.find((group) => group.kind === 'automations')?.total ?? 0)
}
