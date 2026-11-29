import type { InjectionKey, Ref } from 'vue'

import { isGroupOnly } from '@/shared/lib/store-group'
import { flattenStoreTree } from '@/shared/lib/store-tree'

/**
 * An operation is written on a sub-account, never on a group that has live ones (`Main bank` holds `Card`) nor on a parent
 * whose own balance is off (Q61, `isGroupOnly`).
 * `keep`: wallets an edited operation already stands on, offered even when they are such a group.
 */
export function quickWalletNodes(tree: StoreTreeNode[] | undefined, keep: readonly string[] = []): StoreTreeNode[] {
  return flattenStoreTree(tree ?? []).filter(
    (node) =>
      keep.includes(node.store.id) ||
      (!node.store.archived && !isGroupOnly(node.store) && node.children.every((child) => child.store.archived)),
  )
}

/** The wallets of the operation being edited, for every wallet picker of the quick form (`AccountRefPicker`). */
export const QUICK_KEPT_WALLETS: InjectionKey<Ref<string[]>> = Symbol('quick-kept-wallets')
