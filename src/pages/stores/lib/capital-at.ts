/**
 * «Капитал на дату» (capital-at-date): the live account tree with each account's sums replaced by what it held at the
 * end of the chosen day (`get_capital_at`). An account first used after the day is left out; a parent stays while
 * one of its sub-accounts was already open. Today or later is the live tree untouched.
 */
export function capitalAtTree(roots: StoreTreeNode[], at: CapitalAt | undefined): StoreTreeNode[] {
  if (!at || at.is_live) return roots
  const byId = new Map(at.stores.map((entry) => [entry.store_id, entry]))
  const overlay = (node: StoreTreeNode): StoreTreeNode[] => {
    const entry = byId.get(node.store.id)
    if (!entry) return [node]
    const children = node.children.flatMap(overlay)
    if (entry.not_open_yet && children.length === 0) return []
    return [{ ...node, own_base: entry.own_base, subtree_base: entry.subtree_base, children }]
  }
  return roots.flatMap(overlay)
}
