import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { useCardPurchases } from '@/entities/crypto-tx'
import { call } from '@/shared/api/ipc'
import { txId } from '@/shared/lib/transactions'
import { emptyTxFilter } from '@/shared/lib/tx-filter'

import { feedWindow } from '../lib/flow-view'

/** How many operations around the month the page reads to find a row's own. */
const FLOW_OPERATIONS = 2000

/**
 * The operations behind a flow row: exactly the ones the core summed (`tx_ids`), so the feed and the figure cannot
 * disagree. The journal has no filter by id, so the months around the shown one are read once and narrowed here. The ids
 * the journal does not hold are card purchases of the crypto module (card-fx D20): asked for by id, and only then.
 */
export function useFlowOperations(month: MaybeRefOrGetter<string>, ids: MaybeRefOrGetter<readonly string[] | null>) {
  const filter = computed(() => emptyTxFilter(feedWindow(toValue(month))))
  const page = useQuery({
    queryKey: computed(() => ['transactions', 'page', 'month-flow', filter.value]),
    queryFn: () => call<TxPage>('list_transactions_page', { filter: filter.value, offset: 0, limit: FLOW_OPERATIONS }),
    enabled: computed(() => toValue(ids) !== null),
    placeholderData: keepPreviousData,
  })
  const items = computed(() => {
    const wanted = new Set(toValue(ids) ?? [])
    return (page.data.value?.items ?? []).filter((tx) => wanted.has(txId(tx)))
  })
  const elsewhere = computed(() => {
    const own = new Set((page.data.value?.items ?? []).map(txId))
    return page.data.value ? (toValue(ids) ?? []).filter((id) => !own.has(id)) : []
  })
  const purchases = useCardPurchases(() =>
    elsewhere.value.length ? [{ ...feedWindow(toValue(month)), ids: elsewhere.value }] : null,
  )
  const pending = computed(() => toValue(ids) !== null && (page.isPending.value || purchases.pending.value))
  return { items, purchases: purchases.rows, pending, filter }
}
