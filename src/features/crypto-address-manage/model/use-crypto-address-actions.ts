import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { CRYPTO_ACCOUNTS_KEY } from '@/entities/crypto-account'
import { call } from '@/shared/api/ipc'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/** «Обновить сейчас» and «Убрать адрес» of a followed address. */
export function useCryptoAddressActions() {
  const queryClient = useQueryClient()

  const syncNow = useMutation({
    mutationFn: () => call<null>('crypto_sync_now'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CRYPTO_ACCOUNTS_KEY }),
    meta: { success: 'cryptoTrack.addresses.synced', error: 'cryptoTrack.addresses.syncFailed' },
  })

  const forget = useMutation({
    mutationFn: (accountId: string) =>
      call<null>('crypto_forget_account', { input: { account_id: accountId } satisfies CryptoAccountRefInput }),
    onSettled: () => {
      void invalidateVaultData(queryClient)
    },
    // No undo: the address is connected again from the same dialog; its wallet stays in the archive.
    meta: { success: 'cryptoTrack.addresses.forgotten', error: 'cryptoTrack.addresses.forgetFailed' },
  })

  return { syncNow, forget }
}
