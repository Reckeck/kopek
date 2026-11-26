import { ACCOUNT_GROUP_ORDER, type AccountGroupKey, accountGroupOf, liveRoots } from '@/entities/store'

/** The desktop's two columns as drawn: savings and crypto on the left, everyday money and property on the right. */
export const ACCOUNT_GROUP_COLUMNS: [AccountGroupKey[], AccountGroupKey[]] = [
  ['savings', 'crypto', 'other'],
  ['everyday', 'property'],
]

export interface AccountGroup {
  key: AccountGroupKey
  nodes: StoreTreeNode[]
  /** Sum of the group's accounts in the base currency, sub-accounts included. */
  total: number
}

/** The live top-level accounts (no archive, no bonus programmes) by group; empty groups are not listed. */
export function groupAccounts(roots: StoreTreeNode[]): AccountGroup[] {
  const live = liveRoots(roots)
  return ACCOUNT_GROUP_ORDER.map((key) => {
    const nodes = live.filter((node) => accountGroupOf(node.store) === key)
    return { key, nodes, total: nodes.reduce((sum, node) => sum + Number(node.subtree_base), 0) }
  }).filter((group) => group.nodes.length > 0)
}
