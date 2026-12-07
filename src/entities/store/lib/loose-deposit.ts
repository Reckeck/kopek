import { liveRoots } from './purpose-group'

type Placed = {
  store: Pick<Store, 'kind' | 'parent_id' | 'purpose' | 'sub_type' | 'archived'>
  children: readonly unknown[]
}

/**
 * A «вклад» kept as an account of its own (owner 07.12 «Переноси»): a live top-level bank account for savings, without
 * a type and without sub-accounts. It has no «Проценты» and no «Условия» until it is moved under a bank
 * (`attach_store_to_bank`).
 */
export function isLooseDeposit(node: Placed): boolean {
  const store = node.store
  const plain = store.kind === 'bank' && !store.parent_id && !store.sub_type && !store.archived
  return plain && store.purpose === 'savings' && node.children.length === 0
}

/** The loose deposits of the vault, in the tree's order. */
export function looseDeposits(roots: StoreTreeNode[]): StoreTreeNode[] {
  return liveRoots(roots).filter(isLooseDeposit)
}

/** The banks a deposit may sit under: live top-level bank accounts that are not loose deposits themselves. */
export function depositBanks(roots: StoreTreeNode[], exceptId = ''): StoreTreeNode[] {
  return liveRoots(roots)
    .filter((node) => node.store.kind === 'bank' && node.store.id !== exceptId && !isLooseDeposit(node))
    .map((node) => ({ ...node, children: [] }))
}
