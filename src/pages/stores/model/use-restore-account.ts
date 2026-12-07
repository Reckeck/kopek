import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/** «Вернуть» of the archive on «Капитал»: the account and its sub-accounts go back to their class; «Отменить» archives it again. */
export function useRestoreAccount() {
  const queryClient = useQueryClient()
  const refresh = () => {
    void invalidateVaultData(queryClient)
  }
  return useMutation({
    mutationFn: (id: string) => call<null>('archive_store', { id, archived: false }),
    onSuccess: refresh,
    meta: {
      success: 'accountArchived.restored',
      error: 'accountArchived.restoreFailed',
      undo: async (_data, id) => {
        await call<null>('archive_store', { id: id as string, archived: true })
        refresh()
      },
    },
  })
}
