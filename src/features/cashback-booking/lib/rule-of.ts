import { flattenStoreTree } from '@/shared/lib/store-tree'

/** The rule that applies to an account: its own, else the nearest parent's (a card takes its wallet's), as the core reads it. */
export function cashbackRuleOf(tree: StoreTreeNode[] | undefined, storeId: string): CashbackRule | null {
  const stores = flattenStoreTree(tree ?? []).map((node) => node.store)
  let current = stores.find((store) => store.id === storeId)
  for (let depth = 0; current && depth < 8; depth += 1) {
    if (current.cashback) return current.cashback
    const parent: string | null | undefined = current.parent_id
    current = parent ? stores.find((store) => store.id === parent) : undefined
  }
  return null
}
