import type { InjectionKey, Ref } from 'vue'

import { formatMoney } from '@/shared/lib/format'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { isGroupOnly } from '@/shared/lib/store-group'
import { flattenStoreTree } from '@/shared/lib/store-tree'

/**
 * An operation is written on a sub-account, never on a group that has live ones (`Main bank` holds `Card`) nor on a parent
 * whose own balance is off (Q61, `isGroupOnly`).
 * Nor on a wallet the crypto module reads (D12, V16): its operations are attached, not entered.
 * `keep`: wallets an edited operation already stands on, offered even when they are such a group.
 */
export function quickWalletNodes(
  tree: StoreTreeNode[] | undefined,
  keep: readonly string[] = [],
  options: { source?: boolean } = {},
): StoreTreeNode[] {
  return flattenStoreTree(tree ?? []).filter(
    (node) =>
      keep.includes(node.store.id) ||
      (!node.store.archived &&
        !isEngineWallet(node.store) &&
        !isGroupOnly(node.store) &&
        !(options.source && NOT_A_SOURCE.includes(node.store.kind)) &&
        node.children.every((child) => child.store.archived)),
  )
}

/** Money is not spent from a crypto wallet or a property account by hand: an expense source list leaves them out. */
const NOT_A_SOURCE: readonly StoreKind[] = ['crypto', 'property']

/** The wallets a new operation may start on: the expense sources, never a sub-account of an exchange (Bybit spot, futures). */
export function quickDefaultIds(tree: StoreTreeNode[] | undefined): string[] {
  const underExchange = new Set<string>()
  const mark = (nodes: StoreTreeNode[], inside: boolean) => {
    for (const node of nodes) {
      if (inside) underExchange.add(node.store.id)
      mark(node.children, inside || node.store.kind === 'exchange')
    }
  }
  mark(tree ?? [], false)
  return quickWalletNodes(tree, [], { source: true })
    .map((node) => node.store.id)
    .filter((id) => !underExchange.has(id))
}

/**
 * The balance a wallet row shows when the amount is written in `code`: what it holds of that currency. A wallet that
 * holds none keeps its own text.
 */
export function balanceMarks(nodes: readonly StoreTreeNode[], code: string): Record<string, { balance: string }> {
  const marks: Record<string, { balance: string }> = {}
  if (!code) return marks
  for (const node of nodes) {
    const held = node.balances.find((balance) => balance.asset.symbol.toUpperCase() === code.toUpperCase())
    // money: plain — the right-hand text of a wallet row, like the balance of `walletRow`
    if (held) marks[node.store.id] = { balance: formatMoney(held.quantity, { currency: code.toLowerCase() }) }
  }
  return marks
}

/** The wallets of the operation being edited, for every wallet picker of the quick form (`AccountRefPicker`). */
export const QUICK_KEPT_WALLETS: InjectionKey<Ref<string[]>> = Symbol('quick-kept-wallets')
