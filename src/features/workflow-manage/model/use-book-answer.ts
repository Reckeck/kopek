import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { txId } from '@/shared/lib/transactions'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'

/**
 * «Да, записать» of «Записать?» (board «Run confirmation»): the run goes on, at the sum the user may have changed;
 * «Отменить» in the toast removes what it booked, as «Отменить запись» of the journal does.
 */
export function useBookAnswer() {
  const queryClient = useQueryClient()
  const refresh = () => {
    for (const queryKey of [
      WORKFLOW_KEYS.list,
      WORKFLOW_KEYS.runs,
      WORKFLOW_KEYS.waits,
      ...LEDGER_KEYS,
      ...PLANNING_KEYS,
    ])
      void queryClient.invalidateQueries({ queryKey })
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
