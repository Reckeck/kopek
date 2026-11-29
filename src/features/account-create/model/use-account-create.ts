import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS } from '@/shared/lib/planning'
import { STORE_TREE_QUERY_KEY } from '@/shared/lib/store-tree'

/**
 * «Создать счёт» (board 388875): the new account with its opening sum. «Отменить» puts it into the archive — the
 * opening operation keeps it from being deleted, and an archived account counts nowhere.
 */
export function useAccountCreate(onCreated: (store: Store) => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const refresh = () => {
    for (const queryKey of LEDGER_KEYS) void queryClient.invalidateQueries({ queryKey })
  }
  return useMutation({
    mutationFn: (input: CreateStoreInput) => call<Store>('create_store', { input }),
    onSuccess: async (store) => {
      refresh()
      // The new account's page opens once the wallet list knows it: quick add opened there at once starts on it, not on
      // the wallet remembered from before (Q63, found by an e2e order).
      await queryClient.refetchQueries({ queryKey: STORE_TREE_QUERY_KEY })
      onCreated(store)
    },
    meta: {
      success: (data) => t('newAccount.created', { name: (data as Store).name }),
      error: 'newAccount.failed',
      undo: async (data) => {
        await call<null>('archive_store', { id: (data as Store).id, archived: true })
        refresh()
      },
    },
  })
}
