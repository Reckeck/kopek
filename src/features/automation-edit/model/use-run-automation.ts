import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/**
 * «Запустить сейчас» of a repeat: the operation of the automation is booked now, the funds are checked as the
 * schedule checks them (a shortfall is the backend's `INSUFFICIENT_FUNDS`, shown as the error).
 */
export function useRunAutomation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => call<Transaction>('run_automation', { id }),
    onSuccess: () => {
      void invalidateVaultData(queryClient)
    },
    meta: { error: 'automation.runFailed', success: 'automation.ranNow' },
  })
}
