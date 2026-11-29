import { describe, expect, it } from 'vitest'

import { flattenStoreTree } from '@/shared/lib/store-tree'

import { leafGroups } from './store-leaf-select.lib'

const node = (id: string, path: string[], children: StoreTreeNode[] = []) =>
  ({ store: { id, name: path.at(-1) }, path, children, balances: [], subtree_base: '0' }) as unknown as StoreTreeNode

const bybit = node(
  'bybit',
  ['Bybit'],
  [node('futures', ['Bybit', 'Futures']), node('earn', ['Bybit', 'Earn']), node('funding', ['Bybit', 'Funding'])],
)
const tree = [bybit, node('cash', ['Cash'])]

const names = (roots: StoreTreeNode[]) =>
  leafGroups(roots, '').flatMap((group) => group.leaves.map((leaf) => leaf.store.id))

describe('leafGroups', () => {
  it('lists each sub-account once from the nested tree', () => {
    expect(names(tree)).toEqual(['futures', 'earn', 'funding', 'cash'])
  })

  it('lists each sub-account once from a flattened list too', () => {
    expect(names(flattenStoreTree(tree))).toEqual(['futures', 'earn', 'funding', 'cash'])
  })

  it('keeps the parent as the heading of its sub-accounts', () => {
    const [group] = leafGroups(flattenStoreTree(tree), '')
    expect(group.heading).toBe('Bybit')
    expect(group.leaves).toHaveLength(3)
  })
})
