import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { TX_PROPERTY_LINKS_KEY } from '@/shared/api/queries'
import { LEDGER_KEYS } from '@/shared/lib/planning'
import { txId, txMeta } from '@/shared/lib/transactions'

import { revertInput } from '../lib/revert-input'

/**
 * «Это доход от деятельности?» (board «Home — taxes», ADR 07): the income is written back as stored with its kind set;
 * the property link it has stays (it is read first, as the edit form does).
 */
export function useSortIncome() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ tx, kind }: { tx: Transaction; kind: IncomeKind }) => {
      const links = await queryClient.fetchQuery({
        queryKey: TX_PROPERTY_LINKS_KEY,
        queryFn: () => call<TxProperty[]>('tx_property_links'),
      })
      const property = links.find((row) => row.tx_id === txId(tx))?.property_id ?? null
      const transaction = revertInput(tx, property)
      if (!transaction) throw new Error('only an income is sorted')
      transaction.common.tax = { ...(txMeta(tx).tax ?? {}), income_kind: kind }
      return call<Transaction>('update_transaction', { input: { id: txId(tx), transaction, base: tx } })
    },
    onSuccess: () => {
      for (const queryKey of [...LEDGER_KEYS, ['tax-board'], ['tax-export']])
        void queryClient.invalidateQueries({ queryKey })
    },
    meta: { success: 'homeTaxes.sorted', error: 'form.saveFailed' },
  })
}
