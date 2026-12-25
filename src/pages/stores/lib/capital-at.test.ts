import { describe, expect, it } from 'vitest'

import { capitalAtTree } from './capital-at'

const node = (id: string, children: StoreTreeNode[] = []) =>
  ({ store: { id }, own_base: '1', subtree_base: '9', children }) as unknown as StoreTreeNode
const entry = (id: string, own: string, subtree: string, notOpenYet = false) => ({
  store_id: id,
  own_base: own,
  subtree_base: subtree,
  not_open_yet: notOpenYet,
})
const at = (is_live: boolean, stores: StoreCapital[]) =>
  ({ currency: 'USD', date: '2026-03-31', is_live, stores }) as CapitalAt

describe('capitalAtTree', () => {
  const roots = [node('card', [node('pocket')]), node('late')]

  it('keeps the live tree as it is', () => {
    expect(capitalAtTree(roots, at(true, []))).toBe(roots)
    expect(capitalAtTree(roots, undefined)).toBe(roots)
  })

  it('puts the date figures on every account and drops one not open yet', () => {
    const tree = capitalAtTree(
      roots,
      at(false, [entry('card', '5', '7'), entry('pocket', '2', '2'), entry('late', '0', '0', true)]),
    )
    expect(tree.map((item) => item.store.id)).toEqual(['card'])
    expect(tree[0].subtree_base).toBe('7')
    expect(tree[0].children[0].own_base).toBe('2')
  })

  it('keeps a parent that was not open itself while a sub-account was', () => {
    const tree = capitalAtTree(
      [node('card', [node('pocket')])],
      at(false, [entry('card', '0', '2', true), entry('pocket', '2', '2')]),
    )
    expect(tree).toHaveLength(1)
    expect(tree[0].children).toHaveLength(1)
  })

  it('drops a parent with nothing open under it', () => {
    const tree = capitalAtTree(
      [node('card', [node('pocket')])],
      at(false, [entry('card', '0', '0', true), entry('pocket', '0', '0', true)]),
    )
    expect(tree).toEqual([])
  })
})
