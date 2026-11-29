import { type Ref, computed, ref, watch } from 'vue'
import { refDebounced } from '@vueuse/core'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { chainNearDays } from '@/entities/transaction'
import { call } from '@/shared/api/ipc'
import { txId } from '@/shared/lib/transactions'
import { emptyTxFilter } from '@/shared/lib/tx-filter'

/** How many operations the picker lists: a search or a filter finds the rest. */
const PICK_LIMIT = 60

/**
 * The journal for «+ Добавить операцию» (Q79): a search, one wallet, and — for an existing chain — only the days around
 * it (`near`, on by default); the chain's own operations and those already going with it are left out. `picked` is the
 * set of ticked ids.
 */
export function useTxPick(open: Ref<boolean>, flow: () => FlowSummary | null, base: () => Transaction[]) {
  const search = ref('')
  const storeId = ref('')
  const near = ref(true)
  const picked = ref(new Set<string>())
  watch(open, (isOpen) => {
    if (!isOpen) return
    search.value = ''
    storeId.value = ''
    near.value = flow() !== null
    picked.value = new Set()
  })
  const text = refDebounced(search, 200)

  const filter = computed(() => {
    const chain = flow()
    const days = chain && near.value ? chainNearDays(chain) : null
    return emptyTxFilter({
      text: text.value.trim() || null,
      from: days?.from ?? null,
      to: days?.to ?? null,
      scope: { store_ids: storeId.value ? [storeId.value] : [], include_children: true },
    })
  })
  const query = useQuery({
    queryKey: computed(() => ['transactions', 'page', 'chain-pick', filter.value]),
    queryFn: () => call<TxPage>('list_transactions_page', { filter: filter.value, offset: 0, limit: PICK_LIMIT }),
    enabled: open,
    placeholderData: keepPreviousData,
  })
  const taken = computed(() => new Set([...(flow()?.links.map((link) => txId(link.tx)) ?? []), ...base().map(txId)]))
  const rows = computed(() => (query.data.value?.items ?? []).filter((tx) => !taken.value.has(txId(tx))))
  /** The ticked operations, in the order of the list; kept while a search hides them. */
  const known = new Map<string, Transaction>()
  watch(
    rows,
    (list) => {
      for (const tx of list) known.set(txId(tx), tx)
    },
    { immediate: true },
  )
  const pickedTxs = computed(() =>
    [...picked.value].map((id) => known.get(id)).filter((tx): tx is Transaction => Boolean(tx)),
  )

  function toggle(id: string) {
    const next = new Set(picked.value)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    picked.value = next
  }

  return { search, storeId, near, picked, pickedTxs, rows, query, toggle }
}
