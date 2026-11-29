import { describe, expect, it } from 'vitest'

import { txLinkedRequest } from './linked-request'

const BAHT = { symbol: 'THB', name: 'Baht', coingecko_id: null, chain: 'fiat', contract: null } as unknown as AssetRef
const meta = {
  id: 'tx-1',
  timestamp: '2026-11-17T19:14:37Z',
  comment: 'Такси',
  categories: ['taxi'],
  flow_id: null,
  contact_id: 'oleg',
  origin: 'manual',
}
const details = { cash_breakdown: null, unit_price: null, network: null, tx_hash: null }
const payment = (extra: Record<string, unknown> = {}) =>
  ({
    payment: {
      meta: { ...meta, ...extra },
      store_id: 'cash',
      asset: BAHT,
      amount: '350',
      fee: null,
      to: null,
      details,
      price: null,
    },
  }) as unknown as Transaction

describe('txLinkedRequest (Q78, Ctrl Alt Enter)', () => {
  it('starts the next link as «Повторить» of the saved one: kind, wallet, category, contact, currency and amount', () => {
    expect(txLinkedRequest(payment())).toMatchObject({
      kind: 'payment',
      storeId: 'cash',
      categories: ['taxi'],
      contactId: 'oleg',
      amount: '350',
      assetCode: 'THB',
    })
  })

  it('keeps the saved one’s date, unlike a repeat (dated now)', () => {
    expect(txLinkedRequest(payment())?.timestamp).toBe('2026-11-17T19:14:37Z')
  })

  it('is never an edit of the saved one', () => {
    expect(txLinkedRequest(payment())?.edit).toBeUndefined()
  })

  it('falls back to the kind and the date when the form cannot repeat the operation', () => {
    const split = payment({}) as unknown as { payment: Record<string, unknown> }
    split.payment.details = { ...details, cash_breakdown: [{ note: 1 }] }
    expect(txLinkedRequest(split as unknown as Transaction)).toEqual({
      kind: 'payment',
      timestamp: '2026-11-17T19:14:37Z',
    })
  })
})
