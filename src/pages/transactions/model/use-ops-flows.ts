import { type Ref, computed } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** A day either side: the list's days are local, the chains' moments UTC. */
const widen = (day: string, by: number) => {
  const at = new Date(`${day}T00:00:00Z`)
  at.setUTCDate(at.getUTCDate() + by)
  return at.toISOString()
}

/**
 * The chains of the list's period (`list_flows`): the list draws each as one row (boards 371259, 372261).
 * `pending` holds the list's skeleton until the first answer: the chains fold several rows into one, so rows
 * drawn before them would jump when they arrive (rule 17).
 */
export function useOpsFlows(filter: Ref<TxFilter>) {
  const range = computed(() => ({
    from: filter.value.from ? widen(filter.value.from, -1) : undefined,
    to: filter.value.to ? widen(filter.value.to, 2) : undefined,
  }))
  const flows = useQuery({
    queryKey: computed(() => ['transactions', 'flows', range.value]),
    queryFn: () => call<FlowSummary[]>('list_flows', range.value),
    placeholderData: keepPreviousData,
  })
  return { flows: computed(() => flows.data.value ?? null), pending: flows.isPending }
}
