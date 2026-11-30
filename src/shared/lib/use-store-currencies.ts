/** Each account's own currency (`store.currency`, Q72) from the account tree, for `accountCurrency`. */
import { computed } from 'vue'

import { useStoreTree } from '@/shared/api/queries'
import { flattenStoreTree } from '@/shared/lib/store-tree'

export function useStoreCurrencies() {
  const tree = useStoreTree()
  const currencies = computed(
    () =>
      new Map(
        flattenStoreTree(tree.data.value ?? []).flatMap((node) =>
          node.store.currency ? [[node.store.id, node.store.currency] as const] : [],
        ),
      ),
  )
  return (id: string) => currencies.value.get(id) ?? null
}
