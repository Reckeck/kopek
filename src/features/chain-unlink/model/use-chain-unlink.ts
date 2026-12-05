import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/**
 * «Разорвать связь» of a chain (board 371443): each of its operations leaves the chain, they stay as
 * they are. «Отменить» in the toast links them back into the same chain.
 */
export function useChainUnlink(onDone: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { flowId: string; ids: string[] }) => {
      for (const id of input.ids) await call('unlink_transaction', { id })
    },
    onSuccess: () => {
      void invalidateVaultData(queryClient)
      onDone()
    },
    meta: {
      success: 'chain.unlinked',
      error: 'chain.unlinkFailed',
      undo: (_data, input) => {
        const { flowId, ids } = input as { flowId: string; ids: string[] }
        return call('link_transactions', { input: { ids, flow_id: flowId } })
      },
    },
  })
}
