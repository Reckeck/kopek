import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useReportBasisStore } from '@/shared/store'

export const BUDGET_ACTIONS_KEY = ['report', 'budget-actions'] as const

/** What to do this month, most important first; a dismissed item is not in the list. */
export function useBudgetActions(month: MaybeRefOrGetter<string>) {
  const reading = useReportBasisStore()
  return useQuery({
    queryKey: computed(() => [...BUDGET_ACTIONS_KEY, toValue(month), reading.basis]),
    placeholderData: keepPreviousData,
    queryFn: () => call<BudgetAction[]>('get_budget_actions', { month: toValue(month), basis: reading.basis }),
  })
}

/** «×» on an item: hidden for that month. */
export function useDismissBudgetAction(month: MaybeRefOrGetter<string>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (action: Pick<BudgetAction, 'code' | 'subject_id'>) =>
      call<null>('dismiss_budget_action', { code: action.code, subjectId: action.subject_id, month: toValue(month) }),
    meta: { silent: 'a dismissal is visible at once: the row leaves the list' },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BUDGET_ACTIONS_KEY }),
  })
}
