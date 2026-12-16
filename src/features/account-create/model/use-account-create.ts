import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { type PendingAttachment, useAttachPending } from '@/features/attachment-edit/@x/account-create'
import { call } from '@/shared/api/ipc'
import { STORE_TREE_QUERY_KEY } from '@/shared/lib/store-tree'
import { invalidateVaultData } from '@/shared/lib/vault-data'

import { type RentTermsDraft, rentItemInput } from '@/features/utility-edit/@x/account-create'

/** What «Создать» sends: the account, and for a rented home its rent (created with it, both or neither). */
export interface NewAccountRequest {
  input: CreateStoreInput
  rent: RentTermsDraft | null
  /** The rent's contract pages, attached once the rent exists. */
  pages: PendingAttachment[]
}

/**
 * «Создать счёт» (board 388875): the new account with its opening sum. «Отменить» puts it into the archive — the
 * opening operation keeps it from being deleted, and an archived account counts nowhere. A rented home goes through
 * `create_rented_home`: a rent the core refuses leaves no home behind.
 */
export function useAccountCreate(onCreated: (store: Store) => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const attach = useAttachPending()
  const refresh = () => {
    void invalidateVaultData(queryClient)
  }
  return useMutation({
    mutationFn: async ({ input, rent, pages }: NewAccountRequest) => {
      if (!rent) return call<Store>('create_store', { input })
      const made = await call<RentedHome>('create_rented_home', {
        input: { store: input, rent: rentItemInput({ id: '', name: input.name.trim() }, rent) },
      })
      await attach({ kind: 'utility_item', id: made.rent.id }, pages)
      return made.store
    },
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
