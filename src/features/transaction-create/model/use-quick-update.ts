import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { txId } from '@/shared/lib/transactions'
import { txDetailsTx } from '@/shared/lib/tx-details'

import { revertInput } from '../lib/revert-input'
import { invalidateVaultData } from '@/shared/lib/vault-data'

/** What an edit sends: the form's input and the version the form was filled from (`base`, three-way merge). */
export interface QuickUpdateVars {
  id: string
  transaction: TransactionInput
  base: Transaction
  /** The property the operation was linked to before the edit: «Отменить» links it back. */
  baseProperty?: string | null
}

/** «Отменить» of an edit: the stored version goes back over the saved one. */
function undoEdit(saved: unknown, variables: unknown) {
  const vars = variables as QuickUpdateVars
  const transaction = revertInput(vars.base, vars.baseProperty ?? null)
  if (!transaction) return Promise.reject(new Error('this operation kind cannot be put back'))
  const input = { id: vars.id, transaction, base: saved as Transaction }
  return call<Transaction>('update_transaction', { input }).then((restored) => {
    // An open card of the operation shows the version that is back.
    if (txDetailsTx.value && txId(txDetailsTx.value) === vars.id) txDetailsTx.value = restored
    return restored
  })
}

/** Saving the quick form over an existing operation (`update_transaction`, board 466664). */
export function useQuickUpdate(onSaved: (tx: Transaction) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: QuickUpdateVars) => call<Transaction>('update_transaction', { input }),
    onSuccess: (tx) => {
      void invalidateVaultData(queryClient)
      onSaved(tx)
    },
    meta: { success: 'quickAdd.updated', error: 'form.saveFailed', undo: undoEdit },
  })
}
