import { describe, expect, it } from 'vitest'

import { checkedStores, toggleStore } from './multi-scope'

/** Bybit with Spot and Futures under it, and Cash on its own. */
const node = (id: string, parent: string | null = null) => ({ store: { id, parent_id: parent } }) as StoreTreeNode
const NODES = [node('bybit'), node('spot', 'bybit'), node('futures', 'bybit'), node('cash')]
const ALL: StoreScope = { store_ids: [], include_children: true }

describe('checkedStores', () => {
  it('ticks every wallet while the scope is «all»', () => {
    expect([...checkedStores(NODES, ALL)]).toEqual(['bybit', 'spot', 'futures', 'cash'])
  })

  it('ticks a wallet with its sub-accounts when the scope takes children', () => {
    expect([...checkedStores(NODES, { store_ids: ['bybit'], include_children: true })]).toEqual([
      'bybit',
      'spot',
      'futures',
    ])
    expect([...checkedStores(NODES, { store_ids: ['bybit'], include_children: false })]).toEqual(['bybit'])
  })
})

describe('toggleStore', () => {
  it('unticking one wallet of «all» keeps the others, a parent with its whole subtree', () => {
    expect(toggleStore(NODES, ALL, 'cash')).toEqual({ store_ids: ['bybit'], include_children: true })
  })

  it('a parent goes with its sub-accounts', () => {
    expect(toggleStore(NODES, ALL, 'bybit')).toEqual({ store_ids: ['cash'], include_children: true })
    expect(toggleStore(NODES, { store_ids: ['cash'], include_children: true }, 'bybit')).toEqual(ALL)
  })

  it('a sub-account taken out of its parent lists the wallets one by one', () => {
    expect(toggleStore(NODES, { store_ids: ['bybit'], include_children: true }, 'futures')).toEqual({
      store_ids: ['bybit', 'spot'],
      include_children: false,
    })
  })

  it('unticking the last wallet goes back to «all» instead of an empty list', () => {
    expect(toggleStore(NODES, { store_ids: ['cash'], include_children: true }, 'cash')).toEqual(ALL)
  })
})
