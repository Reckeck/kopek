import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { txId } from '@/shared/lib/transactions'

import type { ReconcileEditPlan } from '../lib/reconcile-edit'

/**
 * Saves «Изменить сверку»: the correction is replaced in place (`update_transaction`), or deleted when the
 * balances agree again. `Undo` puts the old correction back (an update back, a deleted one added again).
 */
export function useReconcileEdit(onSaved: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (plan: ReconcileEditPlan) =>
      plan.action === 'delete'
        ? call<null>('delete_transaction', { id: plan.id })
        : call<Transaction>('update_transaction', { input: { id: plan.id, transaction: plan.input, base: plan.base } }),
    onSuccess: () => {
      for (const queryKey of [...LEDGER_KEYS, ...PLANNING_KEYS, ['entity-card']])
        void queryClient.invalidateQueries({ queryKey })
      onSaved()
    },
    meta: {
      success: 'reconcile.editSaved',
      error: 'reconcile.failed',
      undo: async (data: unknown, plan: unknown) => {
        const done = plan as ReconcileEditPlan
        if (done.action === 'delete') return call<Transaction>('add_transaction', { input: done.restore })
        return call<Transaction>('update_transaction', {
          input: { id: txId(data as Transaction), transaction: done.restore },
        })
      },
    },
  })
}
