import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { CRYPTO_ACCOUNTS_KEY } from '@/entities/crypto-account'
import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { STORE_TREE_QUERY_KEY } from '@/shared/lib/store-tree'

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
      for (const queryKey of [CRYPTO_ACCOUNTS_KEY, STORE_TREE_QUERY_KEY, ...LEDGER_KEYS, ...PLANNING_KEYS]) {
        void queryClient.invalidateQueries({ queryKey })
      }
    },
    // No undo: the address is connected again from the same dialog; its wallet stays in the archive.
    meta: { success: 'cryptoTrack.addresses.forgotten', error: 'cryptoTrack.addresses.forgetFailed' },
  })

  return { syncNow, forget }
}
