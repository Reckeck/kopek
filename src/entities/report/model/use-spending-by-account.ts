import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useReportBasisStore } from '@/shared/store'

/** Under `report`, so every ledger write makes it stale with the other reports. */
export const SPENDING_BY_ACCOUNT_KEY = ['report', 'spending-by-account'] as const

/** What each wallet paid out over the `from..to` months (`YYYY-MM`) for the chosen reading. */
export function useSpendingByAccount(
  from: MaybeRefOrGetter<string>,
  to: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
) {
  const reading = useReportBasisStore()
  return useQuery({
    enabled: computed(() => toValue(enabled)),
    queryKey: computed(() => [...SPENDING_BY_ACCOUNT_KEY, toValue(from), toValue(to), reading.basis]),
    placeholderData: keepPreviousData,
    queryFn: () =>
      call<SpendingByAccount>('get_spending_by_account', {
        from: toValue(from),
        to: toValue(to),
        basis: reading.basis,
      }),
  })
}
