import { describe, expect, it } from 'vitest'

import { balanceMarks, quickDefaultIds, quickWalletNodes } from './quick-wallets'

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

  it('an expense source list offers no crypto wallet and no property account', () => {
    const tree = [node('bank', { kind: 'bank' }), node('btc', { kind: 'crypto' }), node('flat', { kind: 'property' })]
    expect(quickWalletNodes(tree, [], { source: true }).map((item) => item.store.id)).toEqual(['bank'])
    expect(quickWalletNodes(tree).map((item) => item.store.id)).toEqual(['bank', 'btc', 'flat'])
  })

  it('never starts on a sub-account of an exchange', () => {
    const tree = [
      node('bybit', { kind: 'exchange', group_only: true }, [
        node('spot', { kind: 'exchange' }),
        node('futures', { kind: 'exchange' }),
      ]),
      node('cash', { kind: 'cash' }),
    ]
    expect(quickDefaultIds(tree)).toEqual(['cash'])
  })

  it('shows the balance of the picked currency on a wallet that holds it', () => {
    const held = (id: string, symbol: string, quantity: string) =>
      ({ ...node(id), balances: [{ asset: { symbol }, quantity }] }) as unknown as StoreTreeNode
    const marks = balanceMarks([held('a', 'USD', '10'), held('b', 'RUB', '5')], 'usd')
    expect(Object.keys(marks)).toEqual(['a'])
    expect(marks.a.balance).toMatch(/10/)
    expect(balanceMarks([held('a', 'USD', '10')], '')).toEqual({})
  })
})
