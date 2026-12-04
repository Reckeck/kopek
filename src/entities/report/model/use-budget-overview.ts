import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useReportBasisStore } from '@/shared/store'

/** Under `report`, so every ledger write makes it stale with the other reports. */
export const BUDGET_OVERVIEW_KEY = ['report', 'budget-overview'] as const

/** The Budget page's month in one call, in the base currency, for the chosen reading (`basis`). */
export function useBudgetOverview(
  month: MaybeRefOrGetter<string>,
  options: { enabled?: MaybeRefOrGetter<boolean> } = {},
) {
  const reading = useReportBasisStore()
  return useQuery({
    enabled: computed(() => toValue(options.enabled ?? true)),
    queryKey: computed(() => [...BUDGET_OVERVIEW_KEY, toValue(month), reading.basis]),
    placeholderData: keepPreviousData,
    queryFn: () => call<BudgetOverview>('get_budget_overview', { month: toValue(month), basis: reading.basis }),
  })
}
