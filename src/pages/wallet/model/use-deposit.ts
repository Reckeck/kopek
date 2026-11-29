import { computed, type Ref } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS } from '@/shared/lib/planning'

/** Q69: what a savings account, deposit or ПДС earned and will earn (`get_deposit_report`, interest by the day). */
export function useDepositReport(id: Ref<string>) {
  return useQuery({
    // no placeholder: another account's interest is not this one's
    queryKey: computed(() => ['deposit-report', id.value]),
    queryFn: () => call<DepositReport>('get_deposit_report', { storeId: id.value }),
  })
}

/** What a terms save sends, with the terms it replaces so «Отменить» can put them back. */
export interface DepositTermsSave {
  input: SetDepositTermsInput
  before: DepositTerms | null
}

/** Q69: saves the terms (`set_deposit_terms`); the account's page and its «Проценты» follow. */
export function useDepositTermsSave() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ input }: DepositTermsSave) => call<Store>('set_deposit_terms', { input }),
    onSuccess: () => {
      for (const queryKey of [...LEDGER_KEYS, ['deposit-report']]) void queryClient.invalidateQueries({ queryKey })
    },
    meta: {
      success: 'depositTerms.saved',
      error: 'depositTerms.saveFailed',
      undo: (_data, variables) => {
        const { input, before } = variables as DepositTermsSave
        return call<Store>('set_deposit_terms', { input: { store_id: input.store_id, terms: before } })
      },
    },
  })
}
