import { describe, expect, it } from 'vitest'

import { walletAncestors } from './wallet-trail'

const node = (id: string, children: StoreTreeNode[] = []) =>
  ({ store: { id, name: id }, children }) as unknown as StoreTreeNode

describe('walletAncestors', () => {
  const tree = [node('bank', [node('savings', [node('deposit')])]), node('cash')]

  it('lists the accounts above a sub-account, top first', () => {
    expect(walletAncestors(tree, 'savings').map((entry) => entry.store.id)).toEqual(['bank'])
    expect(walletAncestors(tree, 'deposit').map((entry) => entry.store.id)).toEqual(['bank', 'savings'])
  })

  it('is empty for a top-level or unknown account', () => {
    expect(walletAncestors(tree, 'cash')).toEqual([])
    expect(walletAncestors(tree, 'gone')).toEqual([])
  })
})
