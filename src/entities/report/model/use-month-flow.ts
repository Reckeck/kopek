import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useReportBasisStore } from '@/shared/store'

/** Under `report`, so every ledger write makes it stale with the other reports. */
export const MONTH_FLOW_KEY = ['report', 'month-flow'] as const

/** The month as one flow (income → mandatory → put aside → flexible → other) for the chosen reading. */
export function useMonthFlow(month: MaybeRefOrGetter<string>) {
  const reading = useReportBasisStore()
  return useQuery({
    queryKey: computed(() => [...MONTH_FLOW_KEY, toValue(month), reading.basis]),
    placeholderData: keepPreviousData,
    queryFn: () => call<MonthFlow>('get_month_flow', { month: toValue(month), basis: reading.basis }),
  })
}

/** One part of the flow day by day, running total against the usual month: `category:<key>`, `flexible` or `fixed`. */
export function useFlowRowDays(month: MaybeRefOrGetter<string>, key: MaybeRefOrGetter<string | null>) {
  const reading = useReportBasisStore()
  return useQuery({
    enabled: computed(() => toValue(key) !== null),
    queryKey: computed(() => [...MONTH_FLOW_KEY, 'days', toValue(month), toValue(key), reading.basis]),
    placeholderData: keepPreviousData,
    queryFn: () =>
      call<CumDay[]>('get_flow_row_days', { month: toValue(month), key: toValue(key), basis: reading.basis }),
  })
}
