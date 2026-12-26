import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

import { heldCurrencies, picksCurrency } from '../lib/quick-currency'

/**
 * A wallet that takes any fiat (owner 27.11 for cash, Q71 for an unbound bank account): whether the amount's currency
 * is chosen on it (`picksCurrency`) and the currencies it holds now, the biggest first. `picks` is false for a bound
 * card or pocket, any other kind and while it loads, which keeps the one-asset behaviour.
 */
export function useWalletCurrencies(storeId: MaybeRefOrGetter<string>) {
  const overview = useQuery({
    // no placeholder: the currencies are this wallet's own, not the last one's
    queryKey: computed(() => ['store', toValue(storeId), true]),
    queryFn: () => call<StoreOverview>('get_store_overview', { storeId: toValue(storeId), includeChildren: true }),
    enabled: computed(() => toValue(storeId) !== ''),
  })
  const picks = computed(() => picksCurrency(overview.data.value?.store))
  const held = computed(() => heldCurrencies(overview.data.value?.subtree_positions ?? []))
  /** The wallet's kind once loaded (`undefined` before), and the assets of what it holds now, the biggest first. */
  const kind = computed(() => overview.data.value?.store.kind)
  const assets = computed(() =>
    (overview.data.value?.subtree_positions ?? []).filter((row) => Number(row.quantity) !== 0).map((row) => row.asset),
  )
  const store = computed(() => overview.data.value?.store)
  return { picks, held, kind, assets, store }
}
