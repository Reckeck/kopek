import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/**
 * «Объединить в один кошелёк»: the pockets an older build split cash into go back into the wallet, one by one, with
 * the account merge of «Сменить вид или перенести» (`apply_store_change`, `merge_into`; the backend copies the vault
 * to `.bak` first). The operations and their history stay; only the split goes.
 */
export function useMergePockets() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ walletId, pocketIds }: { walletId: string; pocketIds: string[] }) => {
      for (const pocketId of pocketIds)
        await call<StoreChangePlan>('apply_store_change', {
          input: { store_id: pocketId, change: { merge_into: { target_id: walletId } } },
        })
    },
    onSuccess: () => {
      void invalidateVaultData(queryClient)
    },
    meta: { success: 'cashWallet.merged', error: 'cashWallet.mergeFailed' },
  })
}
