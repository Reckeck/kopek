import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { txId } from '@/shared/lib/transactions'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/**
 * «Да, записать» of «Записать?» (board «Run confirmation»): the run goes on, at the sum the user may have changed;
 * «Отменить» in the toast removes what it booked, as «Отменить запись» of the journal does.
 */
export function useBookAnswer() {
  const queryClient = useQueryClient()
  const refresh = () => {
    void invalidateVaultData(queryClient)
  }
  return useMutation({
    mutationFn: (input: { id: string; amount?: string }) =>
      call<RunReport>('answer_workflow_wait', {
        input: { id: input.id, yes: true, ...(input.amount ? { amount: input.amount } : {}) },
      }),
    onSuccess: refresh,
    meta: {
      success: 'runActions.recorded',
      error: 'workflow.queue.answerFailed',
      undo: (data) => {
        const ids = (data as RunReport).transactions.map(txId)
        return ids.length ? call('delete_transactions', { ids }).then(refresh) : Promise.resolve()
      },
    },
  })
}
