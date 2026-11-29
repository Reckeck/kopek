// money: plain — the toast after a move is text, not a figure on screen
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { formatMoney } from '@/shared/lib/format'
import { PLANNING_KEYS } from '@/shared/lib/planning'

import { budgetInputOf } from '../lib/budget-fields'
import { type LimitMove, movedLimits } from '../lib/limit-move'

/** A move to write, with the name of the category it covers for the toast. */
export interface LimitMoveVars extends LimitMove {
  toName: string
}

const update = (budget: Budget, limit: string, base: Budget | null) =>
  call<Budget>('update_budget', {
    input: { id: budget.id, budget: { ...budgetInputOf(budget), limit }, base: base ? budgetInputOf(base) : undefined },
  })

/**
 * «Перенести» (boards 475736, 475928): one action that lowers the source limit and raises the overspent one — two
 * `update_budget` calls; when the second is refused the first is put back, so the limits never end half moved. The
 * toast says «Перенесено 1 800 ₽ в «Кафе»», and its «Отменить» puts both limits back.
 */
export function useLimitMove(onMoved: () => void = () => {}) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const refresh = () => {
    for (const queryKey of PLANNING_KEYS) void queryClient.invalidateQueries({ queryKey })
  }
  return useMutation({
    mutationFn: async (vars: LimitMoveVars) => {
      const limits = movedLimits(vars)
      await update(vars.from, limits.from, vars.from)
      try {
        await update(vars.to, limits.to, vars.to)
      } catch (error) {
        await update(vars.from, vars.from.limit, null)
        throw error
      }
    },
    onSuccess: () => {
      refresh()
      onMoved()
    },
    meta: {
      error: 'budgetCategory.moveFailed',
      success: (_data, vars) => {
        const { amount, to, toName } = vars as LimitMoveVars
        return t('budgetCategory.moved', {
          amount: formatMoney(String(amount), { decimals: 0, currency: to.currency }),
          name: toName,
        })
      },
      undo: async (_data, vars) => {
        const { from, to } = vars as LimitMoveVars
        await update(to, to.limit, null)
        await update(from, from.limit, null)
        refresh()
      },
    },
  })
}
