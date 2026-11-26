import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'

/** What an edit sends: the form's input and the version the form was filled from (`base`, three-way merge). */
export interface QuickUpdateVars {
  id: string
  transaction: TransactionInput
  base: Transaction
}

/** Saving the quick form over an existing operation (`update_transaction`, board 466664). */
export function useQuickUpdate(onSaved: (tx: Transaction) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: QuickUpdateVars) => call<Transaction>('update_transaction', { input }),
    onSuccess: (tx) => {
      const keys = [
        ...LEDGER_KEYS,
        ...PLANNING_KEYS,
        ['contacts', 'balances'],
        ['contacts', 'summaries'],
        ['entity-card'],
      ]
      for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey })
      onSaved(tx)
    },
    meta: { success: 'quickAdd.updated', error: 'form.saveFailed' },
  })
}
