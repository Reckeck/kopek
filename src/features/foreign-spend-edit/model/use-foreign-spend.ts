import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/** What a save sends, with the setting it replaces so «Отменить» can put it back. */
export interface ForeignSpendSave {
  storeId: string
  setting: ForeignSpend | null
  before: ForeignSpend | null
}

const write = (storeId: string, setting: ForeignSpend | null) =>
  call<Store>('set_foreign_spend', {
    input: { store_id: storeId, ...(setting ? { setting } : {}) } satisfies SetForeignSpendInput,
  })

/** Sets or clears «Оплата в другой валюте» of an account (`set_foreign_spend`); the account's page follows. */
export function useSetForeignSpend() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ storeId, setting }: ForeignSpendSave) => write(storeId, setting),
    onSuccess: () => {
      void invalidateVaultData(queryClient)
    },
    meta: {
      success: (_data, variables) =>
        (variables as ForeignSpendSave).setting ? 'foreignSpend.saved' : 'foreignSpend.removed',
      error: 'foreignSpend.saveFailed',
      undo: (_data, variables) => {
        const { storeId, before } = variables as ForeignSpendSave
        return write(storeId, before)
      },
    },
  })
}
