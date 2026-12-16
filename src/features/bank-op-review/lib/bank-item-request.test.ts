import { describe, expect, it } from 'vitest'

import { bankItemRequest } from './bank-item-request'

function entry(operation: Partial<BankOperation> | null, storeId: string | null = 'card'): BankInboxEntry {
  return {
    bank_name: 'Demo',
    store_id: storeId,
    categories: [],
    recorded: null,
    item: {
      id: 'one',
      bank: 'demo',
      posted_at: '2026-12-16T10:00:00Z',
      state: 'pending',
      tx_id: null,
      text: { title: 'Demo', text: 'text', big_text: '' },
      operation: operation && {
        rule: 'card',
        rules_version: 1,
        kind: 'expense',
        amount: '20',
        currency: 'RUB',
        merchant: 'Test Cafe',
        mask: '1111',
        balance: null,
        ...operation,
      },
    },
  }
}

describe('quick add from a bank notification', () => {
  it('fills a purchase, at the time the bank told', () => {
    expect(bankItemRequest(entry({}))).toMatchObject({
      kind: 'payment',
      storeId: 'card',
      amount: '20',
      payee: 'Test Cafe',
      timestamp: '2026-12-16T10:00:00Z',
      bank: { item: { id: 'one' } },
    })
    expect(bankItemRequest(entry({ kind: 'refund' })).kind).toBe('topup')
  })

  it('takes the category the user always gives the shop', () => {
    expect(bankItemRequest({ ...entry({}), categories: ['groceries'] }).categories).toEqual(['groceries'])
    expect(bankItemRequest(entry({})).categories).toBeUndefined()
  })

  it('puts the card on the side the money came to or left', () => {
    const incoming = bankItemRequest(entry({ kind: 'transfer_in' }))
    expect(incoming).toMatchObject({ kind: 'transfer', toStoreId: 'card', note: 'Test Cafe' })
    expect(incoming.storeId).toBeUndefined()
    expect(bankItemRequest(entry({ kind: 'transfer_out' })).storeId).toBe('card')
  })

  it('guesses nothing for a new card or an unread text', () => {
    expect(bankItemRequest(entry({}, null)).storeId).toBeUndefined()
    const unread = bankItemRequest(entry(null, null))
    expect(unread).toMatchObject({ kind: 'payment' })
    expect(unread.amount).toBeUndefined()
  })
})
