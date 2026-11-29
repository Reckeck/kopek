import { formatMoney } from '@/shared/lib/format'
import { flattenStoreTree } from '@/shared/lib/store-tree'

/** What the merge picker adds to a line: a note after the name, why it cannot be picked, its own balance. */
export interface MergeMark {
  note?: string
  disabled?: string
  balance?: string
}

export interface MergeTargets {
  /** Every account as one tree, the source's bank first: a parent once, with all its sub-accounts under it. */
  nodes: StoreTreeNode[]
  marks: Record<string, MergeMark>
}

const CRYPTO_KINDS: StoreKind[] = ['crypto', 'exchange']
const boundAsset = (store: Store) =>
  typeof store.binding === 'object' && 'asset' in store.binding ? store.binding.asset.symbol.toUpperCase() : ''

/** Why `target` cannot take the source's operations, or `undefined` when it can. */
function refusal(
  source: StoreTreeNode,
  target: StoreTreeNode,
  t: (key: string, named?: Record<string, unknown>) => string,
) {
  if (target.store.id === source.store.id) return t('accountSettings.change.mergeSelf')
  if (target.store.archived) return t('accountSettings.change.mergeArchived')
  if (target.store.crypto_account_id) return t('accountSettings.change.mergeEngine')
  if (CRYPTO_KINDS.includes(target.store.kind) !== CRYPTO_KINDS.includes(source.store.kind)) {
    return t(
      CRYPTO_KINDS.includes(target.store.kind)
        ? 'accountSettings.change.mergeCrypto'
        : 'accountSettings.change.mergeFiat',
    )
  }
  const bound = boundAsset(target.store)
  const held = new Set(
    [boundAsset(source.store), ...source.balances.map((line) => line.asset.symbol.toUpperCase())].filter(Boolean),
  )
  if (bound && [...held].some((symbol) => symbol !== bound))
    return t('accountSettings.change.mergeCurrency', { currency: bound })
  return undefined
}

/**
 * The merge picker's lines (Q102): every account in one tree, not split by purpose, so a bank shows once with all its
 * sub-accounts. The source stays in place, disabled, «этот счёт»; an account that cannot take its operations is
 * disabled with the reason. A parent's line is the money on the parent itself («на самом банке») and reads that own
 * balance, not the subtree's; a parent without money of its own is a heading. The source's bank goes first: its
 * sub-accounts right under the bank's own line.
 */
export function mergeTargets(
  roots: StoreTreeNode[],
  sourceId: string,
  baseCurrency: string,
  t: (key: string, named?: Record<string, unknown>) => string,
): MergeTargets {
  // A parent that holds no money itself (`group_only`) is left out: the tree draws it as a heading over its children.
  const all = flattenStoreTree(roots).filter((node) => node.store.kind !== 'loyalty' && !node.store.group_only)
  const source = all.find((node) => node.store.id === sourceId)
  if (!source) return { nodes: [], marks: {} }
  const home = source.store.parent_id ? source.path[0] : undefined
  const marks: Record<string, MergeMark> = {}
  for (const node of all) {
    const mark: MergeMark = { disabled: refusal(source, node, t) }
    if (node.children.length > 0) {
      mark.note = t(
        node.store.kind === 'bank' ? 'accountSettings.change.mergeOwnBank' : 'accountSettings.change.mergeOwn',
      )
      // money: plain — a parent's own balance, the right-hand text of its line
      mark.balance = formatMoney(node.own_base, { currency: baseCurrency })
    }
    if (node.store.id === sourceId) mark.note = undefined
    marks[node.store.id] = mark
  }
  const first = (node: StoreTreeNode) => (home !== undefined && node.path[0] === home ? 0 : 1)
  const nodes = all
    .map((node, index) => ({ node, index }))
    .sort((left, right) => first(left.node) - first(right.node) || left.index - right.index)
    .map(({ node }) => node)
  return { nodes, marks }
}
