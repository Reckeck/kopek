import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/** What the «Валюта» row changes: the account and the currency it was kept in before, for «Отменить». */
export interface StoreCurrencyChange {
  id: string
  currency: string
  before: string | null
}

/** Q72: «Валюта» of the account settings — the currency the account is kept in (`set_store_currency`); undoable. */
export function useStoreCurrency() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, currency }: StoreCurrencyChange) => call<Store>('set_store_currency', { id, currency }),
    onSuccess: () => {
      void invalidateVaultData(queryClient)
    },
    meta: {
      success: 'accountSettings.currencySaved',
      error: 'accountSettings.currencyFailed',
      undo: async (_data, input) => {
        const { id, before } = input as StoreCurrencyChange
        await call<Store>('set_store_currency', { id, currency: before })
        void invalidateVaultData(queryClient)
      },
    },
  })
}
