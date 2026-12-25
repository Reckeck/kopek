import { type ComputedRef, computed } from 'vue'

import { totalSums } from '../../lib/currency-sums'
import type { ListEntry } from '../../lib/list-entry'
import { groupByMonth, groupEntriesByDay } from './group-by-day'
import type { TransactionsListProps } from './transactions-list.types'
import type { useLinkedRows } from './use-linked-rows'

/** One drawn row: an operation with its loss and its chain, or a card purchase. */
export type ListRow =
  | { kind: 'tx'; tx: Transaction; id: string; loss: TxLoss | null; chain: FlowSummary | null }
  | { kind: 'purchase'; purchase: CardPurchaseRow; id: string }

/**
 * The list's rows under their days (or months, or one flat group). Each row carries its id and loss once, so the
 * template does not recompute them per binding; a transfer of a listed distributed income stands under the income, not
 * on its own (board 454015), a chain's steps under its head.
 */
export function useListDays(
  props: TransactionsListProps,
  entries: ComputedRef<readonly ListEntry[]>,
  linked: ReturnType<typeof useLinkedRows>,
  rootOf: (storeId: string) => string,
) {
  return computed(() => {
    const byDay = () =>
      groupEntriesByDay(entries.value, Number(props.fxPerUsd ?? 1), rootOf, null, props.baseCurrency ?? null)
    const groups = props.months
      ? groupByMonth(byDay())
      : props.flat
        ? [{ date: '', entries: entries.value, totalBase: 0, partial: false, currencies: [] }]
        : byDay()
    return groups
      .map((day) => ({
        ...day,
        sums: props.baseCurrency ? totalSums(day.currencies, props.baseCurrency) : null,
        rows: day.entries.flatMap((entry): ListRow[] => {
          if (entry.kind === 'purchase') return [{ kind: 'purchase', purchase: entry.purchase, id: entry.id }]
          const id = entry.id
          if (linked.nested(id)) return []
          return [{ kind: 'tx', tx: entry.tx, id, loss: props.losses?.[id] ?? null, chain: linked.chainOf(id) }]
        }),
      }))
      .filter((day) => day.rows.length)
  })
}
