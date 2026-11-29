/**
 * The accounts above a sub-account, top first: «Капитал › Тинькофф › Подушка» (owner, 29.11 — a sub-account's trail
 * named only the section). Empty for a top-level account or an id that is not in the tree.
 */
export function walletAncestors(roots: readonly StoreTreeNode[], id: string): StoreTreeNode[] {
  for (const root of roots) {
    if (root.store.id === id) return []
    const below = walletAncestors(root.children, id)
    if (below.length || root.children.some((child) => child.store.id === id)) return [root, ...below]
  }
  return []
}
