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
export type StorePatch = Partial<Pick<Store, 'name' | 'note' | 'color' | 'purpose'>>

/**
 * `update_store` with the account's own values and the patch on top; `base` keeps remote edits of other fields. The
 * binding, custody and property are left out (`null` keeps them): the core refuses a field that is not the wallet's
 * own, such as a binding on a top-level bank (Q101). Liability, contact and collateral are replaced on every update, so
 * they go as they are.
 */
export function storeUpdateInput(store: Store, patch: StorePatch): UpdateStoreInput {
  return {
    id: store.id,
    name: patch.name ?? store.name,
    color: patch.color ?? store.color,
    note: patch.note ?? store.note,
    purpose: patch.purpose ?? store.purpose,
    binding: null,
    liability: store.liability,
    contact_id: store.contact_id,
    custody: null,
    property: null,
    secured_by: store.secured_by,
    provider: null,
    base: store,
  }
}

/** The edit that puts back what an edit changed: the saved account as the base, the fields from before on top. */
export function storeUndoInput(saved: Store, before: Store): UpdateStoreInput {
  const { name, note, color, purpose } = before
  return storeUpdateInput(saved, { name, note, color, purpose })
}

/** Saves fields of the account settings (name, colour and note, group); «Отменить» puts the old values back. */
export function useStoreUpdate() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: UpdateStoreInput) => call<Store>('update_store', { input }),
    onSuccess: refresh,
    meta: {
      success: 'accountSettings.saved',
      error: 'accountSettings.saveFailed',
      undo: async (data, input) => {
        const before = (input as UpdateStoreInput).base
        if (!before) return
        await call<Store>('update_store', { input: storeUndoInput(data as Store, before) })
      },
    },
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

/**
 * «Удалить»: only an account with no operations and no sub-accounts; the backend refuses the rest. A
 * `STORE_IN_USE` refusal is answered by the delete dialog itself, which offers «В архив» (`DangerCard`).
 */
export function useStoreDelete() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => call<null>('delete_store', { id }),
    onSuccess: refresh,
    meta: {
      success: 'accountSettings.deleted',
      silent: 'the delete dialog shows the refusal: the in-use one offers «В архив», any other becomes a toast',
    },
  })
}

/** «Вернуть из архива» (Q132): the account and its sub-accounts come back; a sub-account of an archived parent waits for it. */
export function useStoreRestore() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (id: string) => call<null>('archive_store', { id, archived: false }),
    onSuccess: refresh,
    meta: {
      success: 'accountArchived.restored',
      error: 'accountArchived.restoreFailed',
      undo: (_data, id) => call<null>('archive_store', { id: id as string, archived: true }),
    },
  })
}
