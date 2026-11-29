/**
 * Several wallets in a filter (board 1084356 «Счета»: a tick per wallet, «Все счета» on top). The picker ticks and
 * unticks wallets; these helpers turn the ticks into the `StoreScope` the backend reads and back. A wallet goes with
 * its sub-accounts. While every ticked wallet has its whole subtree ticked the scope is the top ones with children
 * (a new sub-account joins by itself); otherwise each ticked wallet is listed alone.
 */

const ALL: StoreScope = { store_ids: [], include_children: true }

function childrenOf(nodes: StoreTreeNode[]): Map<string, string[]> {
  const children = new Map<string, string[]>()
  for (const node of nodes) {
    const parent = node.store.parent_id
    if (parent) children.set(parent, [...(children.get(parent) ?? []), node.store.id])
  }
  return children
}

/** The wallet and everything under it among `nodes`. */
function subtree(id: string, children: Map<string, string[]>): string[] {
  return [id, ...(children.get(id) ?? []).flatMap((child) => subtree(child, children))]
}

/** Which of `nodes` the scope ticks, in the list's order; every one while the scope is «all». */
export function checkedStores(nodes: StoreTreeNode[], scope: StoreScope): Set<string> {
  if (scope.store_ids.length === 0) return new Set(nodes.map((node) => node.store.id))
  const children = childrenOf(nodes)
  const picked = new Set(
    scope.include_children ? scope.store_ids.flatMap((id) => subtree(id, children)) : scope.store_ids,
  )
  return new Set(nodes.map((node) => node.store.id).filter((id) => picked.has(id)))
}

/** The scope after a tap on `id`: it and its sub-accounts are ticked or unticked together. */
export function toggleStore(nodes: StoreTreeNode[], scope: StoreScope, id: string): StoreScope {
  const children = childrenOf(nodes)
  const checked = checkedStores(nodes, scope)
  const touched = subtree(id, children)
  const on = !checked.has(id)
  for (const each of touched) {
    if (on) checked.add(each)
    else checked.delete(each)
  }
  if (checked.size === 0 || checked.size === nodes.length) return ALL
  const whole = [...checked].every((each) => (children.get(each) ?? []).every((child) => checked.has(child)))
  if (!whole) return { store_ids: [...checked], include_children: false }
  const parentOf = new Map(nodes.map((node) => [node.store.id, node.store.parent_id]))
  const tops = [...checked].filter((each) => {
    const parent = parentOf.get(each)
    return !parent || !checked.has(parent)
  })
  return { store_ids: tops, include_children: true }
}
