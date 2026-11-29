import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS } from '@/shared/lib/planning'

import { storeUpdateInput } from './use-store-edit'

/** `update_store` with a new `PropertyInfo`; the rest of the account stays as it is. */
export function propertyUpdateInput(store: Store, property: PropertyInfo): UpdateStoreInput {
  return { ...storeUpdateInput(store, {}), property }
}

/**
 * Saves the facts of a property («Объект», owner Q75): its kind, address, purchase, a home's pay day, a car's papers.
 * «Отменить» puts the property back as it was. The utilities and reminders read the pay day and the papers too.
 */
export function usePropertyUpdate() {
  const queryClient = useQueryClient()
  const refresh = () => {
    for (const queryKey of [...LEDGER_KEYS, ['reminders'], ['upcoming'], ['utility-bill'], ['property-summary']]) {
      void queryClient.invalidateQueries({ queryKey })
    }
  }
  return useMutation({
    mutationFn: (input: UpdateStoreInput) => call<Store>('update_store', { input }),
    onSuccess: refresh,
    meta: {
      success: 'propertyCard.saved',
      error: 'accountSettings.saveFailed',
      undo: async (data, input) => {
        const before = (input as UpdateStoreInput).base?.property
        if (!before) return
        await call<Store>('update_store', { input: propertyUpdateInput(data as Store, before) })
        refresh()
      },
    },
  })
}
