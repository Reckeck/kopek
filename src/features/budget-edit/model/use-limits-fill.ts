import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { PLANNING_KEYS } from '@/shared/lib/planning'

import { budgetInputOf } from '../lib/budget-fields'
import type { LimitFill } from '../lib/limits-fill'

/** The fills to write and what the toast calls them («как в октябре», «по среднему»). */
export interface LimitsFillVars {
  fills: LimitFill[]
  label: string
}

/** Set several limits at once (`update_budget` each); the toast's `Undo` puts every old sum back. */
export function useLimitsFill() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const refresh = () => {
    for (const queryKey of PLANNING_KEYS) void queryClient.invalidateQueries({ queryKey })
  }
  return useMutation({
    mutationFn: async ({ fills }: LimitsFillVars) => {
      for (const { budget, limit } of fills) {
        await call<Budget>('update_budget', { input: { id: budget.id, budget: { ...budgetInputOf(budget), limit } } })
      }
    },
    onSettled: refresh,
    meta: {
      error: 'budget.saveFailed',
      success: (_data, vars) => {
        const { fills, label } = vars as LimitsFillVars
        return t('limitsFill.done', { count: fills.length, label }, fills.length)
      },
      undo: async (_data, vars) => {
        for (const { budget } of (vars as LimitsFillVars).fills) {
          await call<Budget>('update_budget', { input: { id: budget.id, budget: budgetInputOf(budget) } })
        }
        refresh()
      },
    },
  })
}
