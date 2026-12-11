import { describe, expect, it } from 'vitest'

import { quickWalletNodes } from './quick-wallets'

const node = (id: string, store: Partial<Store> = {}, children: StoreTreeNode[] = []) =>
  ({ store: { id, archived: false, group_only: false, ...store }, children }) as StoreTreeNode

describe('quick wallets', () => {
  it('offers the sub-accounts, not the group that holds them', () => {
    const tree = [node('bank', {}, [node('card'), node('safe')])]
    expect(quickWalletNodes(tree).map((item) => item.store.id)).toEqual(['card', 'safe'])
  })

  it('never offers a parent whose own balance is off, even when its sub-accounts are archived (Q61)', () => {
    const tree = [node('bank', { group_only: true }, [node('card', { archived: true })]), node('cash')]
    expect(quickWalletNodes(tree).map((item) => item.store.id)).toEqual(['cash'])
  })

  it('keeps the wallets an operation already stands on', () => {
    const tree = [node('bank', { group_only: true }, [node('card')])]
    expect(quickWalletNodes(tree, ['bank']).map((item) => item.store.id)).toEqual(['bank', 'card'])
  })

  it('never offers a wallet the crypto module reads, a kept one stays', () => {
    const tree = [node('bank'), node('wallet', { crypto_account_id: 'acc' }), node('exchange', { kind: 'exchange' })]
    expect(quickWalletNodes(tree).map((item) => item.store.id)).toEqual(['bank', 'exchange'])
    expect(quickWalletNodes(tree, ['wallet']).map((item) => item.store.id)).toEqual(['bank', 'wallet', 'exchange'])
  })
})
