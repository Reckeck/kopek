import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { useCardPurchases } from '@/entities/crypto-tx'
import { call } from '@/shared/api/ipc'
import { shiftDay } from '@/shared/lib/period'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { txId } from '@/shared/lib/transactions'

/** A row of the report: a payment of the journal, or a card purchase the crypto module read. */
export type ConversionRow = { kind: 'tx'; tx: Transaction } | { kind: 'purchase'; purchase: CardPurchaseRow }

/**
 * The payments the report names, as the operation rows draw them: the journal's payments and the card purchases of the
 * period (a day wider on both sides, the report and the lists may cut a day in two zones) of the chosen account, by id.
 */
export function useConversionRows(
  first: MaybeRefOrGetter<string>,
  last: MaybeRefOrGetter<string>,
  store: MaybeRefOrGetter<string>,
) {
  const query = useQuery({
    queryKey: computed(() => ['transactions', 'conversion', toValue(first), toValue(last), toValue(store)]),
    placeholderData: keepPreviousData,
    queryFn: () =>
      call<Transaction[]>('list_transactions', {
        filter: emptyTxFilter({
          kinds: ['payment'],
          from: shiftDay(toValue(first), -1),
          to: shiftDay(toValue(last), 1),
          scope: { store_ids: toValue(store) ? [toValue(store)] : [], include_children: true },
        }),
      }),
  })
  const purchases = useCardPurchases(() => [
    {
      from: shiftDay(toValue(first), -1),
      to: shiftDay(toValue(last), 1),
      ...(toValue(store) ? { store_id: toValue(store) } : {}),
    },
  ])
  const byId = computed(
    () =>
      new Map<string, ConversionRow>([
        ...(query.data.value ?? []).map((tx) => [txId(tx), { kind: 'tx', tx }] as const),
        ...purchases.rows.value.map((purchase) => [purchase.event_id, { kind: 'purchase', purchase }] as const),
      ]),
  )
  const pending = computed(() => query.isPending.value || purchases.pending.value)
  return { byId, pending }
}
