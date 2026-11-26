import { describe, expect, it } from 'vitest'

import { groupAccounts } from './group-accounts'

const node = (name: string, kind: StoreKind, purpose: Purpose, base: string, extra: Partial<Store> = {}) =>
  ({
    store: { id: name, name, kind, purpose, archived: false, ...extra },
    subtree_base: base,
    children: [],
  }) as unknown as StoreTreeNode

describe('groupAccounts', () => {
  it('orders the groups, sums them and skips empty ones', () => {
    const groups = groupAccounts([
      node('Flat', 'property', 'investment', '300'),
      node('Card', 'bank', 'everyday', '100'),
      node('Cash', 'cash', 'everyday', '50'),
    ])
    expect(groups.map((group) => group.key)).toEqual(['everyday', 'property'])
    expect(groups[0]?.total).toBe(150)
  })

  it('puts crypto wallets and exchanges in crypto whatever their purpose', () => {
    const groups = groupAccounts([
      node('Bybit', 'exchange', 'investment', '1'),
      node('Ledger', 'crypto', 'savings', '2'),
    ])
    expect(groups.map((group) => [group.key, group.nodes.length])).toEqual([['crypto', 2]])
  })

  it('keeps the rest under other', () => {
    expect(groupAccounts([node('Broker', 'bank', 'investment', '5')]).map((group) => group.key)).toEqual(['other'])
  })

  it('leaves out archived accounts and bonus programmes', () => {
    const groups = groupAccounts([
      node('Old', 'bank', 'savings', '10', { archived: true }),
      node('Miles', 'loyalty', 'everyday', '5'),
    ])
    expect(groups).toEqual([])
  })
})
