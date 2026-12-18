import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** Under `report`, so every ledger write makes it stale with the other reports. */
export const CAPITAL_CHANGE_KEY = ['report', 'capital-change'] as const

/** The capital at the end of the day before `from` and at `to` (`YYYY-MM-DD`), and the change between. */
export function useCapitalChange(
  from: MaybeRefOrGetter<string>,
  to: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  return useQuery({
    enabled: computed(() => toValue(enabled)),
    queryKey: computed(() => [...CAPITAL_CHANGE_KEY, toValue(from), toValue(to)]),
    placeholderData: keepPreviousData,
    queryFn: () => call<CapitalChange>('get_capital_change', { from: toValue(from), to: toValue(to) }),
  })
}
