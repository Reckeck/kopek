import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { txId } from '@/shared/lib/transactions'

/**
 * «Удалить» of an operation (boards 373011, 466943): no question, the toast offers «Отменить»,
 * which puts the operation back with its property link (`restore_transactions`).
 */
export function useTxDelete(onDeleted?: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (tx: Transaction) => call<DeletedTransaction[]>('delete_transactions', { ids: [txId(tx)] }),
    onSuccess: () => {
      for (const queryKey of [...LEDGER_KEYS, ...PLANNING_KEYS, ['entity-card']])
        void queryClient.invalidateQueries({ queryKey })
      onDeleted?.()
    },
    meta: {
      success: 'opCard.deleted',
      error: 'tx.deleteFailed',
      undo: (data) => call('restore_transactions', { items: data as DeletedTransaction[] }),
    },
  })
}
