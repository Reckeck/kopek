import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { storeUpdateInput } from '@/entities/store'
import { call } from '@/shared/api/ipc'
import { invalidateVaultData } from '@/shared/lib/vault-data'

import { loanFields, type LoanTermsDraft } from '../lib/loan-terms'

/** `update_store` of a loan with the form's terms; everything else stays as the account has it. */
export function loanTermsInput(store: Store, draft: LoanTermsDraft): UpdateStoreInput {
  return { ...storeUpdateInput(store, {}), ...loanFields(draft, store.liability?.limit ?? null) }
}

/** «Сохранить» of a loan's «Условия»; «Отменить» puts the terms from before back. */
export function useLoanTermsSave(onSaved: () => void) {
  const queryClient = useQueryClient()
  const refresh = () => void invalidateVaultData(queryClient)
  return useMutation({
    mutationFn: ({ store, draft }: { store: Store; draft: LoanTermsDraft }) =>
      call<Store>('update_store', { input: loanTermsInput(store, draft) }),
    onSuccess: () => {
      refresh()
      onSaved()
    },
    meta: {
      success: 'accountSettings.saved',
      error: 'accountSettings.saveFailed',
      undo: async (data, variables) => {
        const { store } = variables as { store: Store }
        const { liability, secured_by, contact_id } = store
        await call<Store>('update_store', {
          input: { ...storeUpdateInput(data as Store, {}), liability, secured_by, contact_id },
        })
        refresh()
      },
    },
  })
}
