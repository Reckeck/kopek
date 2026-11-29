// money: plain — the toast after a save is text, not a figure on screen
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { formatMoney } from '@/shared/lib/format'
import { PLANNING_KEYS } from '@/shared/lib/planning'
import { markFreshBudget } from '@/shared/lib/planning-fresh'

import { budgetInputOf } from '../lib/budget-fields'

/** A limit to write: the stored one it replaces (`null` for a new one), what the toast names it, the new fields. */
export interface LimitSaveVars {
  before: Budget | null
  name: string
  input: BudgetInput
  /** The stored limit as this form first saw it, for the backend's «changed elsewhere» check. */
  base?: Budget | null
}

/** Create or update a category limit (`create_budget` / `update_budget`); the toast's `Undo` puts the old one back. */
export function useLimitSave(onSaved: () => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ before, input, base }: LimitSaveVars) =>
      before
        ? call<Budget>('update_budget', {
            input: { id: before.id, budget: input, base: base ? budgetInputOf(base) : undefined },
          })
        : call<Budget>('create_budget', { input }),
    onSuccess: (budget, { before }) => {
      if (!before) markFreshBudget(budget.id)
      for (const queryKey of PLANNING_KEYS) void queryClient.invalidateQueries({ queryKey })
      onSaved()
    },
    meta: {
      error: 'budget.saveFailed',
      success: (_data, vars) => {
        const { before, name, input } = vars as LimitSaveVars
        if (before) return t('budget.updatedOn', { target: name })
        const limit = formatMoney(input.limit, { decimals: 0, currency: input.currency })
        return t('budget.savedOn', { target: name, limit, period: t(`budget.per.${input.period}`) })
      },
      undo: async (data, vars) => {
        const { before } = vars as LimitSaveVars
        if (!before) await call('delete_budget', { id: (data as Budget).id })
        else await call('update_budget', { input: { id: before.id, budget: budgetInputOf(before) } })
        for (const queryKey of PLANNING_KEYS) void queryClient.invalidateQueries({ queryKey })
      },
    },
  })
}
