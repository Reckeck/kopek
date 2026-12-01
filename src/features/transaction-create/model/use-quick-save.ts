import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { quickAddOpen } from '@/shared/lib/quick-add'

import type { PlanSave } from '../lib/quick-expected'
import type { TemplateSave } from '../lib/quick-template'

/** «Раскладываю сам» (B9, B10): the income and its distribution in one `distribute_income` call. */
export interface DistributeSave {
  distribute: { input: TransactionInput; rows: DistributionRow[] }
}

/** A purchase saved with its cashback line in one action (receipt-tax-cashback M2): both are written, or none. */
export interface CashbackSave {
  purchase: { input: TransactionInput; cashback: CashbackBooking }
}

export type QuickSaveInput = TransactionInput | TemplateSave | DistributeSave | PlanSave | CashbackSave

/**
 * What a save wrote; `ask` (B14): the template's rule waits for a confirm, the income was saved whole. A plan or money
 * in transit (v3.4) writes no operation: `tx` is `null` and `planned` the expected item.
 */
export interface QuickSaved {
  tx: Transaction | null
  ask: boolean
  planned?: ExpectedItem
  /** What the cashback line wrote: an undo of the save removes it with the purchase. */
  booked?: CashbackBooked
}

/** The plain write, through a template (B14: its period rule and distribution are the core's), or with a distribution. */
async function write(input: QuickSaveInput): Promise<QuickSaved> {
  if ('plan' in input) {
    // A refund books the expense first; the item then waits for its money back.
    const tx = input.book ? await call<Transaction>('add_transaction', { input: input.book }) : null
    const planned = await call<ExpectedItem>('create_expected', { input: input.plan })
    return { tx, ask: false, planned }
  }
  if ('purchase' in input) {
    const saved = await call<PurchaseWithCashback>('add_purchase_with_cashback', {
      input: { transaction: input.purchase.input, cashback: input.purchase.cashback },
    })
    return { tx: saved.purchase, ask: false, booked: saved.booked }
  }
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
export function useQuickSave(onSaved: (tx: Transaction, ask: boolean, booked?: CashbackBooked) => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: write,
    onSuccess: ({ tx, ask, booked }) => {
      for (const queryKey of [
        ...LEDGER_KEYS,
        ...PLANNING_KEYS,
        ['contacts', 'balances'],
        ['contacts', 'summaries'],
        ['envelopes'],
        ['goals'],
        ['expected'],
        ['purchase-cashback'],
      ])
        void queryClient.invalidateQueries({ queryKey })
      if (tx) onSaved(tx, ask, booked)
      else quickAddOpen.value = false
    },
    // The widget says an operation itself, with `Undo`; a plan is said here.
    meta: {
      success: (data) => {
        const planned = (data as QuickSaved).planned
        return planned && !(data as QuickSaved).tx ? t(`quickExpected.saved.${planned.state}`) : ''
      },
      error: 'form.saveFailed',
    },
  })
}
