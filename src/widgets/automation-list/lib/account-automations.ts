import { flattenStoreTree } from '@/shared/lib/store-tree'

/** An automation of an account: `via` names the sub-account it touches, `null` when it names the account itself. */
export interface AccountAutomation {
  item: MineItem
  via: string | null
}

/** The account and every sub-account under it: id → the sub-account's name, `null` for the account itself. */
export function accountScope(roots: StoreTreeNode[], accountId: string): Map<string, string | null> {
  const scope = new Map<string, string | null>()
  const node = flattenStoreTree(roots).find((entry) => entry.store.id === accountId)
  if (!node) return scope
  scope.set(accountId, null)
  for (const child of flattenStoreTree(node.children)) scope.set(child.store.id, child.store.name)
  return scope
}

/**
 * The one answer to «which automations touch account X» (Q103): the item names it in `stores` (every wallet it touches:
 * a scheme's distribution targets and watched account too, Q113; `from_store`/`to_store` when the list has no `stores`),
 * the account or one of its sub-accounts. A reminder or a price alert names no account, so it never belongs to one. The
 * account page's card and the automations page's «Счёт» filter both read it, so their lists never disagree.
 */
export function accountAutomations(items: MineItem[], roots: StoreTreeNode[], accountId: string): AccountAutomation[] {
  const scope = accountScope(roots, accountId)
  const sides = (item: MineItem) =>
    (item.stores?.length ? item.stores : [item.from_store, item.to_store]).filter(
      (id): id is string => id !== null && scope.has(id),
    )
  return items.flatMap((item) => {
    const touched = sides(item)
    if (!touched.length) return []
    const via = touched.includes(accountId) ? null : (scope.get(touched[0] as string) ?? null)
    return [{ item, via }]
  })
}
