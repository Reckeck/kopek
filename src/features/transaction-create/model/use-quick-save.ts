import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'

import type { TemplateSave } from '../lib/quick-template'

/** «Раскладываю сам» (B9, B10): the income and its distribution in one `distribute_income` call. */
export interface DistributeSave {
  distribute: { input: TransactionInput; rows: DistributionRow[] }
}

export type QuickSaveInput = TransactionInput | TemplateSave | DistributeSave

/** What a save wrote; `ask` (B14): the template's rule waits for a confirm, the income was saved whole. */
export interface QuickSaved {
  tx: Transaction
  ask: boolean
}

/** The plain write, through a template (B14: its period rule and distribution are the core's), or with a distribution. */
async function write(input: QuickSaveInput): Promise<QuickSaved> {
  if ('template' in input)
    return call<TemplateOperation>('create_transaction_from_template', { input: input.template }).then(
      ({ transaction, ask }) => ({ tx: transaction, ask }),
    )
  if ('distribute' in input) {
    const { input: transaction, rows } = input.distribute
    const done = await call<DistributedIncome>('distribute_income', {
      input: { income: { source: 'draft', transaction }, rows },
    })
    return { tx: done.income, ask: false }
  }
  return { tx: await call<Transaction>('add_transaction', { input }), ask: false }
}

/** Writing the quick form's operation (or through its template); the caller says what happens after (the toast is the widget's). */
export function useQuickSave(onSaved: (tx: Transaction, ask: boolean) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: write,
    onSuccess: ({ tx, ask }) => {
      for (const queryKey of [
        ...LEDGER_KEYS,
        ...PLANNING_KEYS,
        ['contacts', 'balances'],
        ['contacts', 'summaries'],
        ['envelopes'],
        ['goals'],
      ])
        void queryClient.invalidateQueries({ queryKey })
      onSaved(tx, ask)
    },
    // The widget says it itself, with `Undo`.
    meta: { success: () => '', error: 'form.saveFailed' },
  })
}
