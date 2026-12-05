import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { type MaybeRefOrGetter, toValue } from 'vue'

import { EXPECTED_KEY } from '@/entities/expected'
import { call } from '@/shared/api/ipc'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/** v34-q6: what the waiting earned on the deposit (`preview_return_to_deposit`); only while the sheet is open. */
export const useDepositReturnPreview = (expectedId: MaybeRefOrGetter<string>, enabled: MaybeRefOrGetter<boolean>) =>
  useQuery({
    queryKey: [...EXPECTED_KEY, 'deposit-return', expectedId],
    queryFn: () => call<DepositReturnPreview>('preview_return_to_deposit', { expectedId: toValue(expectedId) }),
    enabled: () => toValue(enabled) && Boolean(toValue(expectedId)),
  })

/** «Вернуть на вклад»: the closing is cancelled; the accepted interest is booked on the deposit. */
export function useReturnToDeposit(onDone: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ReturnToDepositInput) => call<ExpectedItem>('return_to_deposit', { input }),
    onSuccess: onDone,
    onSettled: () => {
      void invalidateVaultData(queryClient)
    },
    meta: { success: 'depositReturn.done', error: 'depositReturn.failed' },
  })
}
