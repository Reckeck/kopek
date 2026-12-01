import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS } from '@/shared/lib/planning'

/** What a rule save sends, with the rule it replaces so «Отменить» can put it back. */
export interface CashbackRuleSave {
  storeId: string
  rule: CashbackRule | null
  before: CashbackRule | null
}

/** Sets or removes the cashback rule of an account (`set_cashback_rule`); the account's page follows. */
export function useSetCashbackRule() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ storeId, rule }: CashbackRuleSave) =>
      call<Store>('set_cashback_rule', { input: { store_id: storeId, ...(rule ? { rule } : {}) } }),
    onSuccess: () => {
      for (const queryKey of [...LEDGER_KEYS, ['cashback-proposal']]) void queryClient.invalidateQueries({ queryKey })
    },
    meta: {
      success: (_data, variables) =>
        t((variables as CashbackRuleSave).rule ? 'cashbackRule.saved' : 'cashbackRule.removed'),
      error: 'cashbackRule.saveFailed',
      undo: (_data, variables) => {
        const { storeId, before } = variables as CashbackRuleSave
        return call<Store>('set_cashback_rule', { input: { store_id: storeId, ...(before ? { rule: before } : {}) } })
      },
    },
  })
}
