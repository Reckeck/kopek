import { describe, expect, it } from 'vitest'

import { frequentTransfers } from './frequent-transfers'

const transfer = (from: AccountRef, to: AccountRef) => ({ transfer: { from, to } }) as unknown as Transaction
const store = (id: string): AccountRef => ({ store: id })

describe('frequentTransfers', () => {
  it('counts the wallet pairs, the most frequent first, the newer first on a tie', () => {
    const list = [
      transfer(store('card'), store('bybit')),
      transfer(store('card'), store('cash')),
      transfer(store('card'), store('cash')),
      transfer(store('card'), store('deposit')),
    ]
    expect(frequentTransfers(list, ['card', 'cash', 'bybit', 'deposit'])).toEqual([
      { from: 'card', to: 'cash', count: 2 },
      { from: 'card', to: 'bybit', count: 1 },
      { from: 'card', to: 'deposit', count: 1 },
    ])
  })

  it('skips a contact side, a wallet not on offer and other kinds', () => {
    const list = [
      transfer(store('card'), { contact: { contact_id: 'oleg', account_id: null } }),
      transfer(store('card'), store('archived')),
      { payment: {} } as unknown as Transaction,
    ]
    expect(frequentTransfers(list, ['card'])).toEqual([])
  })

  it('keeps to the limit', () => {
    const list = ['a', 'b', 'c', 'd'].map((id) => transfer(store('card'), store(id)))
    expect(frequentTransfers(list, ['card', 'a', 'b', 'c', 'd'], 2)).toHaveLength(2)
  })
})
