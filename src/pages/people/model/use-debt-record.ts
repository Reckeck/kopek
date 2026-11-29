// money: plain — the toasts are text, not a figure on screen
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { formatMoney } from '@/shared/lib/format'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { txId } from '@/shared/lib/transactions'

import { type DebtDraft, debtTransferInput } from '../lib/debt-input'

export interface DebtRecord {
  draft: DebtDraft
  /** Who the toast names: «Долг записан · Олег». */
  name: string
  /** «Вернуть до…» of board 849307: the debt's due date, `YYYY-MM-DD`; the core makes a reminder of it. */
  due?: string
}

/**
 * «Записать долг» (board 849307) and «Записать возврат» (board 849569): one debt transfer with the person, then the
 * due date of a new debt. «Отменить» deletes the operation.
 */
export function useDebtRecord(onDone: () => void) {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const sync = () => {
    for (const queryKey of [...LEDGER_KEYS, ...PLANNING_KEYS, ['contacts'], ['debt-terms']])
      void queryClient.invalidateQueries({ queryKey })
  }
  return useMutation({
    mutationFn: async (record: DebtRecord) => {
      const tx = await call<Transaction>('add_transaction', { input: debtTransferInput(record.draft) })
      if (record.due) {
        await call('set_debt_terms', {
          input: { contact_id: record.draft.contactId, asset: record.draft.asset.symbol, due_at: record.due, note: '' },
        })
      }
      return tx
    },
    onSuccess: () => {
      sync()
      onDone()
    },
    meta: {
      error: 'form.saveFailed',
      success: (_data, vars) => {
        const record = vars as DebtRecord
        const amount = formatMoney(record.draft.amount, { currency: record.draft.asset.symbol, decimals: 0 })
        const key = record.draft.effect === 'lend' || record.draft.effect === 'borrow' ? 'recorded' : 'returned'
        return t(`peopleScreen.debtSheet.${key}`, { name: record.name, amount })
      },
      undo: async (data) => {
        await call('delete_transaction', { id: txId(data as Transaction) })
        sync()
      },
    },
  })
}
