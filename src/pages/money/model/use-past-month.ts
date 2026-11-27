import { computed, type Ref } from 'vue'
import { keepPreviousData, useQueries } from '@tanstack/vue-query'

import { useReport } from '@/entities/report'
import { call } from '@/shared/api/ipc'

import { cashflowFigures, monthFilter, pastRequests, pastStatuses } from '../lib/past-month'

/**
 * A closed month of the Budget from history (`enabled` only off the running month): its cash flow for the figures,
 * and the reports the limits are measured with (`pastRequests`). Each keeps the previous month's data until the next
 * lands (rule 17).
 */
export function usePastMonth(month: Ref<string>, budgets: Ref<readonly Budget[]>, enabled: Ref<boolean>) {
  const flow = useReport('cashflow', () => monthFilter(month.value, null), { enabled })
  const figures = computed(() => {
    const data = flow.data.value
    return data && 'cashflow' in data ? cashflowFigures(data.cashflow) : null
  })

  const requests = computed(() => pastRequests(budgets.value, month.value))
  const reports = useQueries({
    queries: computed(() =>
      requests.value.map((request) => ({
        queryKey: ['report', request.kind, request.filter],
        queryFn: () => call<AnalyticsReport>('get_report', { kind: request.kind, filter: request.filter }),
        enabled: enabled.value,
        placeholderData: keepPreviousData,
      })),
    ),
  })
  const statuses = computed(() => {
    const byId = new Map(requests.value.map((request, index) => [request.id, reports.value[index]?.data]))
    return pastStatuses(budgets.value, month.value, byId)
  })
  const pending = computed(() => flow.isPending.value || reports.value.some((report) => report.isPending))
  const error = computed(() => flow.error.value ?? reports.value.find((report) => report.error)?.error ?? null)
  const refetch = () => Promise.all([flow.refetch(), ...reports.value.map((report) => report.refetch())])

  return { flow, figures, statuses, pending, error, refetch }
}
