import { type Ref, computed, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useResetAfterClose } from '@/shared/lib/close-reset'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { txId } from '@/shared/lib/transactions'
import { emptyTxFilter } from '@/shared/lib/tx-filter'

/** How many operations one sitting goes through: the count in the title is out of these. */
const BATCH = 50

export interface SortChoice {
  tx: Transaction
  category: string
  /** «Всегда так для …»: the rule's pattern, or null without a rule. */
  rule: string | null
}

/**
 * «Без категории · 1 из 2» (board 373155): the operations without a category, one at a time. «Дальше»
 * gives the current one its category (and the rule, when asked), «Пропустить» leaves it; both step on.
 * Each answer comes back with «Отменить» in its toast.
 */
export function useSortOut(open: Ref<boolean>) {
  const queryClient = useQueryClient()
  const queue = useQuery({
    queryKey: ['transactions', 'sort-out'],
    queryFn: () =>
      call<TxPage>('list_transactions_page', { filter: emptyTxFilter({ category: '' }), offset: 0, limit: BATCH }),
    enabled: open,
    placeholderData: (previous) => previous,
  })
  /** The batch is fixed when the sheet opens: a sorted operation leaving the query must not shift the count. */
  const items = ref<Transaction[]>([])
  const index = ref(0)
  watch(
    () => [open.value, queue.data.value] as const,
    ([isOpen, page], before) => {
      if (isOpen && page && (!before?.[0] || !items.value.length)) {
        items.value = page.items
        index.value = 0
      }
    },
  )
  /** The closing sheet keeps its operation on screen; the batch is dropped once it is gone. */
  useResetAfterClose(open, () => (items.value = []))
  const current = computed(() => items.value[index.value] ?? null)

  /** Past the last one the sheet closes on it: stepping beyond would blank the closing sheet. */
  function next() {
    if (index.value + 1 >= items.value.length) open.value = false
    else index.value += 1
  }

  const sort = useMutation({
    mutationFn: async (choice: SortChoice) => {
      const before = await call<TxCategories[]>('set_transaction_categories', {
        changes: [{ id: txId(choice.tx), categories: [choice.category] }],
      })
      const rule = choice.rule
        ? await call<CategorizationRule>('create_categorization_rule', {
            input: { pattern: choice.rule, category: choice.category },
          })
        : null
      return { before, ruleId: rule?.id ?? null }
    },
    onSuccess: () => {
      for (const queryKey of [...LEDGER_KEYS, ...PLANNING_KEYS, ['categorization-rules']])
        void queryClient.invalidateQueries({ queryKey })
      next()
    },
    meta: {
      error: 'sortOut.failed',
      success: (data) => ((data as { ruleId: string | null }).ruleId ? 'sortOut.doneRule' : 'sortOut.done'),
      undo: async (data) => {
        const { before, ruleId } = data as { before: TxCategories[]; ruleId: string | null }
        await call('set_transaction_categories', { changes: before })
        if (ruleId) await call('delete_categorization_rule', { id: ruleId })
      },
    },
  })

  return { queue, items, index, current, next, sort }
}
