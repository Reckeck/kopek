import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** How much passed between me and a contact: sent and received in the base currency, at the price of each operation. */
export function useContactTurnover(contactId: MaybeRefOrGetter<string>) {
  const id = computed(() => toValue(contactId))
  return useQuery({
    queryKey: computed(() => ['transactions', 'contact-turnover', id.value]),
    queryFn: () =>
      call<ContactTurnover>('get_contact_turnover', {
        input: { contact_id: id.value, account_id: null } satisfies ContactTurnoverInput,
      }),
    placeholderData: keepPreviousData,
    enabled: computed(() => !!id.value),
  })
}
