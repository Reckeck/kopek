import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { similarFilter, similarLocation, txId } from '@/shared/lib/transactions'
import { txDetailsTx } from '@/shared/lib/tx-details'

/**
 * The operation the card at `?open=tx:<id>` shows. The row it was opened from hands its copy over
 * (`openTxDetails`), so the card draws at once; an address opened cold (a reload, a link) reads the
 * journal once. Saving an edit refreshes it with the rest of the ledger (`['transactions']`).
 */
export function useTxCard(id: MaybeRefOrGetter<string | null>) {
  const handed = () => {
    const tx = txDetailsTx.value
    return tx && txId(tx) === toValue(id) ? tx : undefined
  }
  const query = useQuery({
    queryKey: computed(() => ['transactions', 'card', toValue(id)]),
    queryFn: async () => {
      const wanted = toValue(id)
      const fresh = handed()
      const all = await call<Transaction[]>('list_transactions', { filter: emptyTxFilter() })
      return all.find((tx) => txId(tx) === wanted) ?? fresh ?? null
    },
    initialData: handed,
    staleTime: Number.POSITIVE_INFINITY,
    enabled: computed(() => Boolean(toValue(id))),
    placeholderData: keepPreviousData,
  })
  /** A placeholder from the previous card is not this card. */
  const tx = computed(() => {
    const data = query.data.value ?? handed() ?? null
    return data && txId(data) === toValue(id) ? data : null
  })

  /** «Похожие операции · 46» (board 438825): how many the list it leads to holds. */
  const similar = computed(() => (tx.value ? similarFilter(tx.value) : null))
  const similarCount = useQuery({
    queryKey: computed(() => ['transactions', 'similar-count', similar.value]),
    queryFn: () =>
      call<TxPage>('list_transactions_page', { filter: similar.value, offset: 0, limit: 1 }).then((page) => page.total),
    enabled: computed(() => similar.value !== null),
    placeholderData: keepPreviousData,
  })
  const similarTo = computed(() => (tx.value ? similarLocation(tx.value) : null))

  return {
    query,
    tx,
    similarTo,
    similarCount: computed(() => (similar.value ? (similarCount.data.value ?? null) : null)),
  }
}
