import { computed, type Ref } from 'vue'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { txId, txMeta } from '@/shared/lib/transactions'
import { txDetailsTx } from '@/shared/lib/tx-details'

import { periodInput } from '../lib/tx-period'

interface PeriodChangeVars {
  tx: Transaction
  period: OpPeriod | null
  spread: Spread | null
}

/** An open card of the operation shows the version just written. */
function shown(tx: Transaction) {
  if (txDetailsTx.value && txId(txDetailsTx.value) === txId(tx)) txDetailsTx.value = tx
  return tx
}

/** «Отменить»: the stored period and spread go back over the saved version. */
function undoChange(saved: unknown, variables: unknown) {
  const { tx } = variables as PeriodChangeVars
  const meta = txMeta(tx)
  const transaction = periodInput(tx, meta.period ?? null, meta.spread ?? null)
  if (!transaction) return Promise.reject(new Error('only an income or an expense has a period'))
  return call<Transaction>('update_transaction', {
    input: { id: txId(tx), transaction, base: saved as Transaction },
  }).then(shown)
}

/**
 * «Изменить период» of a saved income or expense (spec redesign-b, Operation detail): what each month counts before
 * and after (`preview_period_change`, months at zero on both sides left out), and the write (`update_transaction`).
 */
export function usePeriodChange(
  tx: Ref<Transaction>,
  draft: Ref<{ period: OpPeriod | null; spread: Spread | null }>,
  open: Ref<boolean>,
) {
  const queryClient = useQueryClient()
  const effect = useQuery({
    queryKey: computed(() => ['period-change', txId(tx.value), draft.value]),
    queryFn: () =>
      call<PeriodEffect>('preview_period_change', {
        id: txId(tx.value),
        period: draft.value.period ?? undefined,
        spread: draft.value.spread ?? undefined,
      }),
    enabled: computed(() => open.value && draft.value.period !== null),
    placeholderData: keepPreviousData,
    retry: false,
  })
  const save = useMutation({
    mutationFn: ({ tx: stored, period, spread }: PeriodChangeVars) => {
      const transaction = periodInput(stored, period, spread)
      if (!transaction) return Promise.reject(new Error('only an income or an expense has a period'))
      return call<Transaction>('update_transaction', { input: { id: txId(stored), transaction, base: stored } })
    },
    onSuccess: (saved) => {
      for (const queryKey of [...LEDGER_KEYS, ...PLANNING_KEYS]) void queryClient.invalidateQueries({ queryKey })
      shown(saved)
    },
    meta: { success: 'txPeriod.saved', error: 'form.saveFailed', undo: undoChange },
  })
  return { effect, save }
}
