import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { type MaybeRefOrGetter, toValue } from 'vue'

import { EXPECTED_KEY } from '@/entities/expected'
import { call } from '@/shared/api/ipc'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/** What closing the deposit gives today (`preview_deposit_close`); only while the sheet is open. */
export const useDepositClosePreview = (storeId: MaybeRefOrGetter<string>, enabled: MaybeRefOrGetter<boolean>) =>
  useQuery({
    queryKey: [...EXPECTED_KEY, 'deposit-close', storeId],
    queryFn: () => call<DepositClosePreview>('preview_deposit_close', { storeId: toValue(storeId) }),
    enabled: () => toValue(enabled) && Boolean(toValue(storeId)),
    placeholderData: keepPreviousData,
  })

/** «Закрыть вклад»: the balance goes «в пути»; «Отменить» cancels the closing. */
export function useCloseDeposit(onDone: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CloseDepositInput) => call<ExpectedItem>('close_deposit', { input }),
    onSuccess: onDone,
    onSettled: () => {
      void invalidateVaultData(queryClient)
    },
    meta: {
      success: 'depositClose.done',
      error: 'depositClose.failed',
      undo: (data: unknown) =>
        call('set_expected_state', { id: (data as ExpectedItem).id, expectedState: 'cancelled' }),
    },
  })
}
