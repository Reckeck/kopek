import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/**
 * Cash is one wallet holding money in any fiat (owner, 27.11): for a cash wallet, the currencies it holds now, the
 * biggest first. `isCash` is false for any other wallet (and while it loads), which keeps the one-asset behaviour.
 */
export function useCashCurrencies(storeId: MaybeRefOrGetter<string>) {
  const overview = useQuery({
    // no placeholder: the currencies are this wallet's own, not the last one's
    queryKey: computed(() => ['store', toValue(storeId), true]),
    queryFn: () => call<StoreOverview>('get_store_overview', { storeId: toValue(storeId), includeChildren: true }),
    enabled: computed(() => toValue(storeId) !== ''),
  })
  const isCash = computed(() => overview.data.value?.store.kind === 'cash')
  const held = computed(() => {
    const byCode = new Map<string, number>()
    for (const position of overview.data.value?.subtree_positions ?? []) {
      if (Number(position.quantity) === 0) continue
      const code = position.asset.symbol.toUpperCase()
      byCode.set(code, (byCode.get(code) ?? 0) + Number(position.value_base))
    }
    return [...byCode].sort((left, right) => right[1] - left[1]).map(([code]) => code)
  })
  return { isCash, held }
}
