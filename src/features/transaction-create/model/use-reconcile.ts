import { computed, type Ref } from 'vue'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { txId, txMeta } from '@/shared/lib/transactions'

/** The account's ledger balances now (`get_adjustment_draft`), asked when the reconcile opens; for an edit, at the correction's moment without it. */
export function useReconcileDraft(storeId: Ref<string>, open: Ref<boolean>, edit?: Ref<Transaction | null>) {
  const at = computed(() => (edit?.value ? txMeta(edit.value).timestamp : null))
  const replaces = computed(() => (edit?.value ? txId(edit.value) : null))
  return useQuery({
    queryKey: computed(() => ['adjustment-draft', storeId.value, at.value ?? 'now', replaces.value]),
    queryFn: () =>
      call<AdjustmentDraft>('get_adjustment_draft', {
        input: { store_id: storeId.value, at: at.value, replaces: replaces.value },
      }),
    enabled: computed(() => open.value && Boolean(storeId.value)),
    placeholderData: keepPreviousData,
  })
}

/** Writes the reconcile's operation (`add_transaction`); `Undo` deletes it. */
export function useReconcileSave(onSaved: () => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: TransactionInput) => call<Transaction>('add_transaction', { input }),
    onSuccess: () => {
      for (const queryKey of [...LEDGER_KEYS, ...PLANNING_KEYS]) void queryClient.invalidateQueries({ queryKey })
      onSaved()
    },
    meta: {
      success: 'reconcile.saved',
      error: 'reconcile.failed',
      undo: (data) => call('delete_transaction', { id: txId(data as Transaction) }),
    },
  })
}
