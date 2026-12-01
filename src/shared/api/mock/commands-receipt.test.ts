import { describe, expect, it } from 'vitest'

import { mockStores, mockTransactions, newStore } from './demo'
import { mock } from './dispatch'

const RUB: AssetIdent = { symbol: 'RUB', name: 'Russian Ruble', coingecko_id: null, chain: 'fiat', contract: null }
const refusal = async (call: () => Promise<unknown>) => {
  try {
    await call()
    return null
  } catch (error) {
    return error as { code: string; message: string }
  }
}

const payment = (storeId: string, receipt: ReceiptAmount | undefined) => ({
  input: {
    type: 'payment',
    common: {
      timestamp: '2026-11-05T09:00:00Z',
      comment: 'lunch',
      categories: ['groceries'],
      flow_id: null,
      contact_id: null,
      price_usd: null,
      fx_override: null,
      price: null,
      price_currency: null,
      receipt,
    },
    store_id: storeId,
    asset: RUB,
    amount: '3000',
    fee: null,
    to: null,
    details: {},
  },
})

describe('M1 the receipt amount in the mock', () => {
  const card = newStore('Карта чек', 'bank', '#facc15')
  mockStores.push(card)

  it('keeps «по чеку» on a payment and writes nothing when it is empty', async () => {
    const stored = (await mock('add_transaction', payment(card.id, { amount: '1200', currency: 'thb' }))) as Transaction
    if (!('payment' in stored)) throw new Error('not a payment')
    expect(stored.payment.meta.receipt).toEqual({ amount: '1200', currency: 'thb' })
    const plain = (await mock('add_transaction', payment(card.id, undefined))) as Transaction
    if (!('payment' in plain)) throw new Error('not a payment')
    expect('receipt' in plain.payment.meta).toBe(false)
  })

  it('refuses the paid currency and a non-positive amount like the core', async () => {
    const before = mockTransactions.length
    expect(
      (await refusal(() => mock('add_transaction', payment(card.id, { amount: '10', currency: 'RUB' }))))?.code,
    ).toBe('INVALID_INPUT')
    expect(
      (await refusal(() => mock('add_transaction', payment(card.id, { amount: '0', currency: 'thb' }))))?.code,
    ).toBe('INVALID_INPUT')
    expect(mockTransactions.length).toBe(before)
  })
})
