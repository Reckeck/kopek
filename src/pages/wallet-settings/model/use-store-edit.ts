import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS } from '@/shared/lib/planning'

/** What an account's own fields change on the screen: its card, the account list, the ledger. */
function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    for (const queryKey of LEDGER_KEYS) void queryClient.invalidateQueries({ queryKey })
  }
}

/** The fields the account settings edit; the rest stays as the account has it. */
export type StorePatch = Partial<Pick<Store, 'name' | 'note' | 'purpose'>>

/** `update_store` with the account's own values and the patch on top; `base` keeps remote edits of other fields. */
export function storeUpdateInput(store: Store, patch: StorePatch): UpdateStoreInput {
  return {
    id: store.id,
    name: patch.name ?? store.name,
    color: store.color,
    note: patch.note ?? store.note,
    purpose: patch.purpose ?? store.purpose,
    binding: store.binding,
    liability: store.liability,
    contact_id: store.contact_id,
    custody: store.custody,
    property: store.property,
    secured_by: store.secured_by,
    provider: null,
    base: store,
  }
}

/** Saves one field of the account settings (name, note, group). */
export function useStoreUpdate() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: UpdateStoreInput) => call<Store>('update_store', { input }),
    onSuccess: refresh,
    meta: { success: 'accountSettings.saved', error: 'accountSettings.saveFailed' },
  })
}

/** «В архив»: the account leaves the lists; its operations stay. */
export function useStoreArchive() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => call<null>('archive_store', { id, archived: true }),
    onSuccess: refresh,
    meta: {
      success: 'accountSettings.archived',
      error: 'accountSettings.archiveFailed',
      undo: (_data, id) => call<null>('archive_store', { id: id as string, archived: false }),
    },
  })
}

/** «Удалить»: only an account with no operations and no sub-accounts; the backend refuses the rest. */
export function useStoreDelete() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => call<null>('delete_store', { id }),
    onSuccess: refresh,
    meta: { success: 'accountSettings.deleted', error: 'accountSettings.deleteFailed' },
  })
}
