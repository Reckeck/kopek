import { computed, type ComputedRef } from 'vue'

import { useStoreTree } from '@/shared/api/queries'
import { flattenStoreTree } from '@/shared/lib/store-tree'

import { type MoreContext, moreContextOf } from '../lib/quick-more'

/** What the wallets of the operation (`storeIds`, blanks ignored) allow in «Ещё». */
export function useMoreContext(storeIds: () => readonly string[]): ComputedRef<MoreContext> {
  const tree = useStoreTree()
  return computed(() => {
    const nodes = flattenStoreTree(tree.data.value ?? [])
    const ids = storeIds().filter(Boolean)
    const kinds = nodes.filter((node) => ids.includes(node.store.id)).map((node) => node.store.kind)
    const property = nodes.some((node) => node.store.kind === 'property' && !node.store.archived)
    return moreContextOf(kinds, property)
  })
}
